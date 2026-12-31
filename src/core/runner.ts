/**
 * Runs the rooms from the background, one at a time. Chrome can stop this code at any moment,
 * so it keeps nothing important in memory: each event reads the room, changes it and saves it.
 */
import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { ChatEvent, ChatOrder, RoomOrder } from '../shared/messages.ts';
import { withCodeRequest } from './code.ts';
import { heldBy, heldChatbots } from './held.ts';
import { PROMPTS } from './prompts.ts';
import { hasMoreTopics, MORE_TOPICS } from './research/research.ts';
import { putAwayTexts, trashSaved, wholeRoom } from './saver.ts';
import { changeStep, createRoom, isActive, isAnswered, type PauseReason, type Room, type RoomRequest, type Step } from './room.ts';
import { isOverTime, usedMs } from './stop.ts';
import { loadRoom, loadRooms, loadWarned, moveOldRoom, removeRoom, saveRoom, saveWarned } from './store.ts';
import { TOOLS } from './tools/index.ts';

const WAKE_ALARM = 'wake';
const LOAD_MS = 45_000;
const RESUME_ALARM = 'resume';
/** When a site does not say when its limit ends, and the least to wait before looking again. */
const LIMIT_MS = 60 * 60_000;
const LIMIT_LEAST_MS = 10 * 60_000;
/** How long an answer can take. A research can think and search for long. */
const answerMinutes = (room: Room): number => (room.tool === 'research' ? 40 : 10);
/** Present while Chrome stays open: the numbers of its tabs mean nothing after that. */
const SESSION_KEY = 'session';
const MAX_SHAPES = 3;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** One change at a time, in order. */
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(newSession).then(work);
  queue = result.catch(() => {});
  return result;
}

/** Raised at once by a stop, so that work already in the queue sends nothing more. */
const stopRequested = new Set<string>();

/** After Chrome was closed, the tabs are gone: running rooms open their chats again. */
async function newSession(): Promise<void> {
  if (SESSION_KEY in (await chrome.storage.session.get(SESSION_KEY))) return;
  await moveOldRoom();
  await putAwayTexts();
  for (const room of await loadRooms()) {
    if (Object.keys(room.tabs).length === 0 && room.runningSince === null) continue;
    await saveRoom({ ...room, tabs: {}, runningSince: room.status === 'running' ? Date.now() : null });
  }
  await chrome.storage.session.set({ [SESSION_KEY]: true });
}

const warn = async (chatbot: ChatbotId): Promise<void> => saveWarned([...new Set([...(await loadWarned()), chatbot])]);

/** Changes the status and keeps the clock of the room right. */
async function setStatus(room: Room, status: Room['status'], pauseReason: PauseReason | null = null): Promise<Room> {
  const now = Date.now();
  return saveRoom({
    ...room, status, pauseReason,
    pauses: pauseReason ? [...room.pauses, pauseReason] : room.pauses,
    usedMs: usedMs(room, now),
    runningSince: status === 'running' ? now : null,
  });
}

const pause = async (room: Room, reason: PauseReason, ends: number | null = null): Promise<void> => {
  const now = Date.now();
  const resumeAt = reason === 'limit' ? Math.max(ends ?? now + LIMIT_MS, now + LIMIT_LEAST_MS) + 60_000 : null;
  await setStatus({ ...room, resumeAt }, 'paused', reason);
  await setResumeAlarm();
  await startWaiting();
};

/** Chrome keeps this alarm also while it is closed, and then it rings when it opens. */
async function setResumeAlarm(): Promise<void> {
  const times = (await loadRooms()).flatMap((room) => (room.status === 'paused' && room.resumeAt ? [room.resumeAt] : []));
  if (times.length) await chrome.alarms.create(RESUME_ALARM, { when: Math.min(...times) });
  else await chrome.alarms.clear(RESUME_ALARM);
}

/** Starts the oldest waiting room when no other is sending. */
async function startWaiting(): Promise<void> {
  const rooms = await loadRooms();
  if (rooms.some((room) => room.status === 'running')) return;
  const held = heldChatbots(rooms, await loadWarned());
  const ready = rooms.filter((room) => room.status === 'waiting' && !heldBy(room, held));
  // A research can take days, so the others go before its next step.
  const isLong = (room: Room): number => Number(room.tool === 'research');
  const next = ready.sort((a, b) => isLong(a) - isLong(b) || a.createdAt.localeCompare(b.createdAt))[0];
  if (!next) return void (await chrome.alarms.clear(WAKE_ALARM));

  await chrome.alarms.create(WAKE_ALARM, { periodInMinutes: 0.5 });
  await proceed(await setStatus(next, 'running'));
}

/** The answers are in the room now, and each one links to its chat. */
async function finish(room: Room, status: 'done' | 'stopped'): Promise<void> {
  await setStatus({ ...room, tabs: {} }, status);
  for (const tab of Object.values(room.tabs)) await chrome.tabs.remove(tab).catch(() => {});
}

/** Plans what comes next if everything is answered, and gives every open message to its chat. */
async function proceed(room: Room): Promise<void> {
  let current = room;
  if (current.steps.every(isAnswered)) {
    if (await letOthersGo(current)) return;
    const tool = TOOLS[current.tool];
    current = { ...current, title: current.title ?? tool.title?.(current) ?? null };
    const next = tool.next(current);
    if (next.length === 0) {
      await finish(current, 'done');
      return startWaiting();
    }
    if (current.tool === 'research') current = await closeOldChats(current, next.map(({ chat }) => chat));
    const first = Math.max(0, ...current.steps.map((step) => step.turn)) + 1;
    const steps = next.map(({ chat, chatbot, text, round, authors }, index): Step => ({
      turn: first + index, round, chat, chatbot,
      chatId: current.steps.findLast((step) => step.chat === chat)?.chatId ?? null,
      phase: 'planned', problem: null, codeAskedAgain: false, acceptAsIs: false, copies: 0, authors: authors ?? null,
      sent: withCodeRequest(text, current.id, first + index, current.language),
      answer: null, code: null, startedAt: new Date().toISOString(), endedAt: null,
    }));
    current = await saveRoom({ ...current, steps: [...current.steps, ...steps] });
  }

  for (const { turn } of current.steps.filter((step) => !isAnswered(step))) {
    const result = await deliver(current, turn);
    if (typeof result === 'string') return pause(changeStep(current, turn, { problem: result }), result);
    current = result;
  }
}

/** Between two steps of a research, a room that waits can go first. */
async function letOthersGo(room: Room): Promise<boolean> {
  if (room.tool !== 'research') return false;
  const rooms = await loadRooms();
  const held = heldChatbots(rooms, await loadWarned());
  if (!rooms.some((other) => other.status === 'waiting' && other.tool !== 'research' && !heldBy(other, held))) return false;
  await setStatus(room, 'waiting');
  await startWaiting();
  return true;
}

/** Every topic has its own chats, so those of the one before are over. The time limit is for each step. */
async function closeOldChats(room: Room, next: string[]): Promise<Room> {
  const topicOf = (chat: string): string => chat.replace(/-[a-z]+$/, '');
  const tabs = { ...room.tabs };
  for (const [chat, tab] of Object.entries(tabs)) {
    if (next.some((item) => topicOf(item) === topicOf(chat))) continue;
    await chrome.tabs.remove(tab).catch(() => {});
    delete tabs[chat];
  }
  return { ...room, tabs, usedMs: 0, runningSince: Date.now() };
}

const isFirstOfChat = (room: Room, step: Step): boolean => room.steps.find((item) => item.chat === step.chat) === step;

/** The chat page never sends the same message twice, so this can be repeated. */
async function deliver(room: Room, turn: number): Promise<Room | PauseReason> {
  if (stopRequested.has(room.id)) return room;
  const step = room.steps.find((item) => item.turn === turn)!;
  let current = room;
  if (current.tabs[step.chat] === undefined) {
    if (step.phase !== 'planned' && !step.chatId) {
      if (!CHATBOTS.find((item) => item.id === step.chatbot)!.forgetsUnanswered) return 'unsure';
      return deliver(await saveRoom(changeStep(room, turn, { phase: 'planned', codeAskedAgain: false })), turn);
    }
    current = await openChat(current, step);
  }
  const tab = current.tabs[step.chat];
  if (tab === undefined) return 'closed';

  const order: ChatOrder = {
    chat: 'deliver', room: room.id, turn, text: step.sent,
    hasHistory: step.chatId !== null || step.phase === 'sent',
    startedChat: isFirstOfChat(room, step) ? step.chatId : null,
    askCode: step.codeAskedAgain ? PROMPTS[room.language].codeAgain(`RT-${room.id}-${turn}-done`) : null,
    askAnswer: step.unanswered ? PROMPTS[room.language].answerAgain(`RT-${room.id}-${turn}-done`) : null,
    minutes: answerMinutes(room),
    acceptAsIs: step.acceptAsIs,
  };
  for (const end = Date.now() + LOAD_MS; Date.now() < end && !stopRequested.has(room.id); await sleep(500)) {
    if (await tell(tab, order).then(() => true, () => false)) return current;
    if (!(await chrome.tabs.get(tab).catch(() => null))) return 'closed';
  }
  return stopRequested.has(room.id) ? current : 'unknown';
}

const tell = (tab: number, order: ChatOrder): Promise<unknown> => chrome.tabs.sendMessage(tab, order);

/** A tab next to our page. Both chatbots also write and answer in a tab that nobody sees. */
async function openChat(room: Room, step: Step): Promise<Room> {
  const { newChatUrl, chatUrl } = CHATBOTS.find((item) => item.id === step.chatbot)!;
  const url = step.chatId ? chatUrl(step.chatId) : newChatUrl;
  const id = await openTab(url, Object.keys(room.tabs).length);
  if (id === undefined) return room;
  // Chrome may unload hidden tabs to save memory, and the answer would be lost.
  await chrome.tabs.update(id, { autoDiscardable: false }).catch(() => {});
  return saveRoom({ ...room, tabs: { ...room.tabs, [step.chat]: id } });
}

async function openTab(url: string, position: number): Promise<number | undefined> {
  const [page] = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
  const home = page && (await chrome.tabs.get(page.tabId).catch(() => null));
  const place = home ? { windowId: home.windowId, index: home.index + 1 + position } : {};
  const tab = await chrome.tabs.create({ url, active: false, ...place }).catch(() => null);
  // Chrome can be running without any window.
  return tab?.id ?? (await chrome.windows.create({ url }))?.tabs?.[0]?.id;
}

/** The page shows the room at once: opening its chats takes some seconds, and other rooms may be at it. */
async function begin(request: RoomRequest): Promise<string> {
  const room = await saveRoom(createRoom(request));
  // If Chrome stops this code before the room starts, the alarm starts it.
  await chrome.alarms.create(WAKE_ALARM, { periodInMinutes: 0.5 });
  void inOrder(startWaiting);
  return room.id;
}

export function handleOrder(order: RoomOrder): Promise<string | null> {
  if (order.order === 'stop' || order.order === 'delete') stopRequested.add(order.id);
  if (order.order === 'start') return begin(order.request);
  return inOrder(async () => {
    if (order.order === 'allow') {
      await saveWarned((await loadWarned()).filter((id) => id !== order.chatbot));
      await startWaiting();
      return null;
    }
    const room = await loadRoom(order.id);
    if (!room) return null;
    if (order.order === 'continue') await goOn(room);
    else if (order.order === 'archive' || order.order === 'restore') await saveRoom({ ...room, archived: order.order === 'archive' });
    else {
      if (isActive(room)) {
        for (const tab of Object.values(room.tabs)) await tell(tab, { chat: 'stop' }).catch(() => {});
        await finish(room, 'stopped');
      }
      if (order.order === 'delete') {
        await trashSaved(room.id);
        await removeRoom(room.id);
      }
      await startWaiting();
    }
    return room.id;
  });
}

/** A research that was stopped goes on where it was, and one that is finished takes more topics. */
async function reopen(entry: Room): Promise<void> {
  // Its text may be only in the storage.
  const room = await wholeRoom(entry).catch(() => null);
  if (!room || room.tool !== 'research' || (room.status === 'done' && !hasMoreTopics(room))) return;
  stopRequested.delete(room.id);
  const rounds = room.limits.rounds + (room.status === 'done' ? MORE_TOPICS : 0);
  // What had no answer is asked again.
  await saveRoom({ ...room, steps: room.steps.filter(isAnswered), limits: { ...room.limits, rounds }, usedMs: 0, status: 'waiting' });
  await startWaiting();
}

async function goOn(room: Room): Promise<void> {
  if (room.status === 'stopped' || room.status === 'done') return reopen(room);
  if (room.status !== 'paused') return;
  stopRequested.delete(room.id);
  const tabs = { ...room.tabs };
  for (const [chat, tab] of Object.entries(tabs)) if (!(await chrome.tabs.get(tab).catch(() => null))) delete tabs[chat];
  const isAgain = (step: Step): boolean => !isAnswered(step) && (step.problem === 'unsure' || step.problem === 'no-answer' || step.problem === 'limit') && isFirstOfChat(room, step);
  for (const { chat } of room.steps.filter(isAgain)) {
    if (tabs[chat] !== undefined) await chrome.tabs.remove(tabs[chat]).catch(() => {});
    delete tabs[chat];
  }
  const steps = room.steps.map((step): Step => {
    if (step.problem === null || isAnswered(step)) return step;
    // The user looked, and accepts that the message is sent again, in a new chat.
    if (isAgain(step)) return { ...step, phase: 'planned', chatId: null, codeAskedAgain: false, problem: null };
    const change: Partial<Step> =
      // Looking at the same answer again would only pause again.
      step.problem === 'no-code' ? { acceptAsIs: true }
      : step.problem === 'limit' ? { unanswered: true }
      : { codeAskedAgain: false };
    return { ...step, ...change, problem: null };
  });
  const allowed = room.steps.filter((step) => step.problem === 'warning').map((step) => step.chatbot);
  if (allowed.length) await saveWarned((await loadWarned()).filter((id) => !allowed.includes(id)));
  const usedMs = room.pauseReason === 'timeout' ? 0 : room.usedMs;
  await saveRoom({ ...room, tabs, steps, usedMs, status: 'waiting', pauseReason: null, resumeAt: null });
  await setResumeAlarm();
  await startWaiting();
}

/** Returns true when the event was taken, so the chat page can stop repeating it. */
export function handleEvent(event: ChatEvent, tabId: number | undefined): Promise<boolean> {
  // The page draws what is growing by itself.
  if (event.event === 'alive' || event.event === 'growing') return Promise.resolve(true);
  return inOrder(async () => {
    const room = await loadRoom(event.room);
    const step = room?.steps.find((item) => item.turn === event.turn);
    if (event.event === 'sending') return maySend(room, step, tabId);
    if (!room || !step || room.tabs[step.chat] !== tabId || isAnswered(step)) return true;
    // An answer that arrives during a pause is kept; the room goes on when the user says so.
    if (room.status !== 'running' && room.status !== 'paused') return true;

    const chatId = event.chatId ?? step.chatId;
    if (event.event === 'sent') {
      await saveRoom(changeStep(room, step.turn, { phase: 'sent', chatId, unanswered: false }));
      return true;
    }

    const { result } = event;
    if (result.outcome === 'answered') {
      const answered = changeStep(room, step.turn, {
        phase: 'answered', chatId, problem: null, answer: result.text, code: result.code, copies: result.copies,
        endedAt: new Date().toISOString(), sent: TOOLS[room.tool].record?.(step.sent) ?? step.sent,
      });
      if (room.status === 'paused') await saveRoom(answered);
      else if (result.code === 'blocked') await pause(answered, 'blocked');
      else await proceedWhenReady(await saveRoom(answered));
    } else if (room.status === 'paused') {
      // Already waiting for the user, who will find this problem too when going on.
      if (result.outcome === 'warning') await warn(step.chatbot);
    } else if (result.outcome === 'no-code' && !step.codeAskedAgain) {
      await proceed(await saveRoom(changeStep(room, step.turn, { chatId, codeAskedAgain: true })));
    } else {
      if (result.outcome === 'warning') await warn(step.chatbot);
      const shapes = [...room.shapes, ...(result.shape ? [result.shape] : [])].slice(-MAX_SHAPES);
      await pause({ ...changeStep(room, step.turn, { chatId, problem: result.outcome }), shapes }, result.outcome, result.ends);
    }
    return true;
  });
}

async function maySend(room: Room | null, step: Step | undefined, tabId: number | undefined): Promise<boolean> {
  if (!room || !step || room.tabs[step.chat] !== tabId || room.status !== 'running' || isAnswered(step) || stopRequested.has(room.id)) return false;
  // A first message goes to a new chat, also when the site lost the chat that it had.
  if (step.phase === 'planned' || (isFirstOfChat(room, step) && !step.codeAskedAgain)) {
    await saveRoom(changeStep(room, step.turn, { phase: 'sending', chatId: isFirstOfChat(room, step) ? null : step.chatId }));
  }
  return true;
}

const proceedWhenReady = async (room: Room): Promise<void> => {
  if (room.steps.every(isAnswered)) await proceed(room);
};

/** Called by the alarm and when Chrome opens: goes on after an interruption, and enforces the time limit. */
export function wakeUp(): Promise<void> {
  return inOrder(async () => {
    for (const paused of await loadRooms()) if (paused.status === 'paused' && paused.resumeAt && paused.resumeAt <= Date.now()) await goOn(paused);
    await setResumeAlarm();
    const room = (await loadRooms()).find((item) => item.status === 'running');
    if (!room) return startWaiting();
    await chrome.alarms.create(WAKE_ALARM, { periodInMinutes: 0.5 });
    if (isOverTime(room, Date.now())) {
      for (const tab of Object.values(room.tabs)) await tell(tab, { chat: 'stop' }).catch(() => {});
      return pause(room, 'timeout');
    }
    return proceed(room);
  });
}
