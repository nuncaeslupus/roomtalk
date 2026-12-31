/**
 * Runs the rooms from the background, one at a time. Chrome can stop this code at any moment,
 * so it keeps nothing important in memory: each event reads the room, changes it and saves it.
 */
import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { ChatEvent, ChatOrder, RoomOrder } from '../shared/messages.ts';
import { withCodeRequest } from './code.ts';
import { heldBy, heldChatbots } from './held.ts';
import { PROMPTS } from './prompts.ts';
import { putAwayTexts, trashSaved } from './saver.ts';
import { changeStep, createRoom, isActive, isAnswered, type PauseReason, type Room, type RoomRequest, type Step } from './room.ts';
import { isOverTime, usedMs } from './stop.ts';
import { loadRoom, loadRooms, loadWarned, moveOldRoom, removeRoom, saveRoom, saveWarned } from './store.ts';
import { TOOLS } from './tools/index.ts';

const WAKE_ALARM = 'wake';
const LOAD_MS = 45_000;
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

const pause = async (room: Room, reason: PauseReason): Promise<void> => {
  await setStatus(room, 'paused', reason);
  await startWaiting();
};

/** Starts the oldest waiting room when no other is sending. */
async function startWaiting(): Promise<void> {
  const rooms = await loadRooms();
  if (rooms.some((room) => room.status === 'running')) return;
  const held = heldChatbots(rooms, await loadWarned());
  const ready = rooms.filter((room) => room.status === 'waiting' && !heldBy(room, held));
  const next = ready.sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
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
    const next = TOOLS[current.tool].next(current);
    if (next.length === 0) {
      await finish(current, 'done');
      return startWaiting();
    }
    const first = current.steps.length + 1;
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

async function goOn(room: Room): Promise<void> {
  if (room.status !== 'paused') return;
  stopRequested.delete(room.id);
  const tabs = { ...room.tabs };
  for (const [chat, tab] of Object.entries(tabs)) if (!(await chrome.tabs.get(tab).catch(() => null))) delete tabs[chat];
  const isAgain = (step: Step): boolean => !isAnswered(step) && (step.problem === 'unsure' || step.problem === 'no-answer') && isFirstOfChat(room, step);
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
      : { codeAskedAgain: false };
    return { ...step, ...change, problem: null };
  });
  const allowed = room.steps.filter((step) => step.problem === 'warning').map((step) => step.chatbot);
  if (allowed.length) await saveWarned((await loadWarned()).filter((id) => !allowed.includes(id)));
  const usedMs = room.pauseReason === 'timeout' ? 0 : room.usedMs;
  await saveRoom({ ...room, tabs, steps, usedMs, status: 'waiting', pauseReason: null });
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
      await saveRoom(changeStep(room, step.turn, { phase: 'sent', chatId }));
      return true;
    }

    const { result } = event;
    if (result.outcome === 'answered') {
      const answered = changeStep(room, step.turn, {
        phase: 'answered', chatId, problem: null, answer: result.text, code: result.code, copies: result.copies,
        endedAt: new Date().toISOString(),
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
      await pause({ ...changeStep(room, step.turn, { chatId, problem: result.outcome }), shapes }, result.outcome);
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
