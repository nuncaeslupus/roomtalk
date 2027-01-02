/**
 * Runs the rooms from the background. Chrome can stop this code at any moment,
 * so it keeps nothing important in memory: each event reads the room, changes it and saves it.
 */
import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { ChatEvent, ChatOrder, ReadReply, RoomOrder } from '../shared/messages.ts';
import { LOAD_MS, SILENT_MS } from '#pace';
import { withCodeRequest } from './code.ts';
import { busyChatbots, heldBy, heldChatbots, isLimited, limitedChatbots } from './held.ts';
import { fill, ROOM_TEXTS } from './languages/index.ts';
import { promptsIn } from './prompts.ts';
import { setSkip, takeTurn } from './pace.ts';
import { changeGuest, droppedSteps, type GuestChange } from './research/guests.ts';
import { withTime } from './research/progress.ts';
import { progressOf } from './research/progress.ts';
import { readGo } from './research/prompts.ts';
import { startedTopics } from './research/research.ts';
import { putAwayTexts, trashSaved, wholeRoom } from './saver.ts';
import { addNotice, changeStep, createRoom, isActive, isAnswered, NO_MAXIMUM, type PauseReason, type Room, type RoomRequest, type Said, type Step } from './room.ts';
import { isOverTime, usedMs } from './stop.ts';
import { loadRoom, loadRooms, loadWarned, moveOldRoom, removeRoom, saveRoom, saveWarned } from './store.ts';
import { TOOLS } from './tools/index.ts';
import { takesWords } from './tools/research.ts';

const WAKE_ALARM = 'wake';
/** What loading the page again can solve: sites sometimes draw nothing in a tab that nobody sees. */
const STUCK: PauseReason[] = ['unknown', 'no-answer', 'too-long', 'unsure'];
/** A second opinion with one of these, after all the tries, is left out of its topic. */
const HUNG: PauseReason[] = ['unknown', 'no-answer', 'unsure', 'timeout'];
/** The time at which the tab is also shown for a moment. */
const SHOWN_AT = 2;
const mostRefreshes = (room: Room): number => (room.tool === 'research' ? 10 : 2);
/** The page of a long answer can stay in the past, while the chat has all of it: loading it again is cheaper than another message. */
const LOOKS = 8;
/** A page that hangs is given up after these tries, because everything else waits meanwhile. */
const MOST_SILENT = 3;
const READ_MS = 30_000;
const RESUME_ALARM = 'resume';
/** When a site does not say when its limit ends, and the least to wait before looking again. */
const LIMIT_MS = 60 * 60_000;
const LIMIT_LEAST_MS = 10 * 60_000;
/** A second opinion waits for a limit that ends before this. For a longer one, its topic goes on without it. */
const LIMIT_SHORT_MS = 30 * 60_000;
/** A time that is further than any weekly limit was not read right. */
const LIMIT_MOST_MS = 8 * 24 * 60 * 60_000;
const limitOver = (ends: number | null | undefined, now: number): number => Math.max(ends ?? now + LIMIT_MS, now + LIMIT_LEAST_MS) + 60_000;
/** How long an answer can take. A research can think and search for long. */
const answerMinutes = (room: Room, step: Step): number => (isDeep(room, step) ? 90 : room.tool === 'research' ? 40 : 10);
const isDeep = (room: Room, step: Step): boolean => room.deep === true && step.part === 'opinion' && step.chatbot === 'gemini';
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

/** After the extension was updated its tabs are still open, but their pages no longer answer to it. */
async function closeLostTabs(room: Room): Promise<void> {
  for (const [chat, id] of Object.entries(room.tabs)) {
    const tab = await chrome.tabs.get(id).catch(() => null);
    const site = CHATBOTS.find((item) => item.id === room.steps.find((step) => step.chat === chat)?.chatbot)?.newChatUrl;
    // After Chrome was closed, the same number may be a tab of the user, which never has our mark (see `openChat`).
    if (site && tab?.autoDiscardable === false && tab.url?.startsWith(new URL(site).origin)) await chrome.tabs.remove(id).catch(() => {});
  }
}

/** After Chrome was closed or the extension updated, running rooms open their chats again. */
async function newSession(): Promise<void> {
  if (SESSION_KEY in (await chrome.storage.session.get(SESSION_KEY))) return;
  await moveOldRoom();
  await putAwayTexts();
  for (const room of await loadRooms()) {
    if (Object.keys(room.tabs).length === 0 && room.runningSince === null) continue;
    await closeLostTabs(room);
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
  const resumeAt = reason === 'day-limit' ? ends : reason === 'limit' ? limitOver(ends, now) : null;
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

/**
 * Gives work to every room that can go on. Rooms run side by side, and each chatbot answers one of them
 * at a time: a room waits only for the chatbots that are busy.
 */
async function startWaiting(): Promise<void> {
  for (;;) {
    const rooms = await loadRooms();
    const held = heldChatbots(rooms, await loadWarned());
    const taken = new Set([...held, ...busyChatbots(rooms), ...limitedChatbots(rooms, Date.now())]);
    const ready = rooms.filter((room) =>
      !stopRequested.has(room.id) && (room.status === 'running' || (room.status === 'waiting' && !heldBy(room, held)))
      && (room.steps.every(isAnswered) || room.steps.some((step) => step.queued && !taken.has(step.chatbot))));
    // A research can take days, so the others get each chatbot first.
    const isLong = (room: Room): number => Number(room.tool === 'research' && !isTalking(room));
    const next = ready.sort((a, b) => isLong(a) - isLong(b) || a.createdAt.localeCompare(b.createdAt))[0];
    if (!next) {
      if (rooms.some((room) => room.status === 'running' || room.status === 'waiting')) await chrome.alarms.create(WAKE_ALARM, { periodInMinutes: 0.5 });
      else await chrome.alarms.clear(WAKE_ALARM);
      return;
    }
    const room = next.status === 'running' ? next : await setStatus(next, 'running');
    if (room.steps.every(isAnswered)) await plan(room);
    else await handOut(room, taken);
  }
}

/** The user waits for the lead to answer. */
const isTalking = (room: Room): boolean => room.steps.length > 0 && room.says?.at(-1)?.turn === room.steps.at(-1)!.turn;

/** The answers are in the room now, and each one links to its chat. */
async function closeChats(room: Room): Promise<void> {
  for (const tab of Object.values(room.tabs)) await chrome.tabs.remove(tab).catch(() => {});
}

async function finish(room: Room, status: 'done' | 'stopped'): Promise<void> {
  await setStatus({ ...room, tabs: {} }, status);
  await closeChats(room);
}

/** Everything is answered: writes the next messages, which wait for their chatbots, or ends the room. */
async function plan(room: Room): Promise<void> {
  let current = withTime(await hear(room), Date.now());
  const tool = TOOLS[current.tool];
  current = { ...current, title: current.title ?? tool.title?.(current) ?? null };
  const next = tool.next(current);
  if (typeof next === 'string') {
    // After its conclusions, a talk leaves the research as finished as it was.
    if (current.steps.findLast((step) => step.part !== 'chat')?.part === 'synthesis') return finish(current, 'done');
    if (next === 'questions') return pause(current, next);
    // The user may take days to look at the topic. A chat that is needed again opens by its address.
    const closed = await saveRoom({ ...current, tabs: {} });
    await closeChats(current);
    return pause(closed, next);
  }
  if (next.length === 0) return finish(current, 'done');
  if (current.tool === 'research') current = await closeOldChats(current, next.map(({ chat }) => chat));
  const first = Math.max(current.lastTurn ?? 0, ...current.steps.map((step) => step.turn)) + 1;
  const steps = next.map(({ chat, chatbot, text, round, authors, part }, index): Step => withKnownLimit(current, {
    turn: first + index, round, chat, chatbot, ...(part && { part }),
    chatId: current.steps.findLast((step) => step.chat === chat)?.chatId ?? null,
    phase: 'planned', queued: true, problem: null, codeAskedAgain: false, acceptAsIs: false, copies: 0, authors: authors ?? null,
    sent: withCodeRequest(text, current.id, first + index, current.language, current.tool === 'conversation' && !authors),
    answer: null, code: null, startedAt: new Date().toISOString(), endedAt: null,
  }));
  // The clock of a research counts each phase, because all of it can take days.
  const clock = current.tool === 'research' ? { usedMs: 0, runningSince: Date.now() } : {};
  await rest(await saveRoom({ ...current, ...clock, steps: [...current.steps, ...steps] }));
}

/** Before the time that its site gave, a second opinion is not asked again: it waits if that is soon, and otherwise its topic goes on without it. */
function withKnownLimit(room: Room, step: Step): Step {
  const now = Date.now();
  const until = step.part === 'opinion' ? Math.max(0, ...room.steps.filter(({ chatbot }) => chatbot === step.chatbot).map((item) => item.limitedUntil ?? 0)) : 0;
  if (until <= now) return step;
  return until <= now + LIMIT_SHORT_MS ? { ...step, limitedUntil: until } : { ...step, ...leftOut(room, step), limitedUntil: until };
}

/** Gives each message to its chat, if its chatbot is free. With all of them busy, the room waits and its clock stops. */
async function handOut(room: Room, taken: Set<ChatbotId>): Promise<void> {
  let current = room;
  for (const { turn, chatbot } of room.steps.filter((step) => step.queued)) {
    if (taken.has(chatbot)) continue;
    taken.add(chatbot);
    const done = await give(await saveRoom(changeStep(current, turn, { queued: false })), turn);
    if (!done) return;
    current = done;
  }
}

/** Null when the room had to stop. */
async function give(room: Room, turn: number): Promise<Room | null> {
  const result = await deliver(room, turn);
  if (typeof result !== 'string') return result;
  // No page answered, not even a new one: the alarm tries again in a moment, and the other chats go on.
  const step = room.steps.find((item) => item.turn === turn)!;
  const refreshed = step.refreshed ?? 0;
  const saved = (await loadRoom(room.id)) ?? room;
  if (result === 'unknown' && refreshed < mostRefreshes(room)) return saveRoom(changeStep(saved, turn, { refreshed: refreshed + 1 }));
  if (canGoWithout(step, result)) return goWithout(saved, step);
  await pause(changeStep(room, turn, { problem: result }), result);
  return null;
}

const canGoWithout = (step: Step, problem: PauseReason): boolean => step.part === 'opinion' && HUNG.includes(problem);

const leftOut = (room: Room, step: Step): Partial<Step> =>
  ({ phase: 'answered', queued: false, problem: null, answer: '', code: 'blocked', endedAt: new Date().toISOString(), sent: TOOLS[room.tool].record?.(step.sent) ?? step.sent });

/** The research goes on without this opinion, as when its chatbot says that it can't answer. The next topic asks that chatbot again. */
async function goWithout(room: Room, step: Step): Promise<Room> {
  const { [step.chat]: tab, ...tabs } = room.tabs;
  const next = await saveRoom({
    ...changeStep(room, step.turn, leftOut(room, step)),
    tabs,
  });
  if (tab !== undefined) await inTime(chrome.tabs.remove(tab)).catch(() => {});
  return next;
}

/** A second opinion met the usage limit of its site, and only that opinion waits: once, and for a short time. */
async function meetLimit(room: Room, step: Step, ends: number | null | undefined): Promise<Room> {
  const now = Date.now();
  if (!ends || ends > now + LIMIT_MOST_MS) return goWithout(room, step);
  if (step.limitedUntil || ends > now + LIMIT_SHORT_MS) return goWithout(changeStep(room, step.turn, { limitedUntil: limitOver(ends, now) }), step);
  const { [step.chat]: tab, ...tabs } = room.tabs;
  // It goes again in a new chat, because the one it has stays without an answer.
  const next = await saveRoom({ ...changeStep(room, step.turn, { phase: 'planned', chatId: null, queued: true, refreshed: 0, codeAskedAgain: false, limitedUntil: limitOver(ends, now) }), tabs });
  if (tab !== undefined) await inTime(chrome.tabs.remove(tab)).catch(() => {});
  return next;
}

/** A room whose messages all wait for a chatbot waits too, and its clock stops. */
async function rest(room: Room): Promise<void> {
  const open = room.steps.filter((step) => !isAnswered(step));
  if (room.status === 'running' && open.length > 0 && open.every((step) => step.queued)) await setStatus(room, 'waiting');
}

/** Gives again the messages that their chats have already: Chrome may have stopped this code, or closed a tab. */
async function giveAgain(room: Room): Promise<void> {
  let current: Room | null = room;
  for (const { turn } of room.steps.filter((step) => !isAnswered(step) && !step.queued)) if (current) current = await give(current, turn);
  if (current) await rest(current);
}

/** Takes what the user said meanwhile, and what they wrote in the chat of the lead. */
async function hear(room: Room): Promise<Room> {
  const end = room.steps.at(-1);
  if (!end) return room;
  let says = room.says ?? [];
  let current = room;
  if (room.asks && !end.goes && !says.some((item) => item.turn === end.turn) && takesWords(room)) {
    says = [...says, { turn: end.turn, text: room.asks, extra: null, ...(end.part === 'chat' ? { kind: 'chat' } : { kind: 'go', waited: true }) }];
    current = { ...current, says, asks: '' };
  }
  // The user asked in the talk for a topic, and the lead starts it.
  if (end.goes && !says.some((item) => item.turn === end.turn)) {
    says = [...says, { turn: end.turn, text: room.asks ?? '', kind: 'go', extra: null }];
    const rounds = Math.min(NO_MAXIMUM, Math.max(room.limits.rounds, startedTopics(room).length + end.goes));
    current = { ...current, says, asks: '', limits: { ...room.limits, rounds } };
  }
  const said = says.at(-1);
  if (said?.turn !== end.turn || said.extra !== null) return current;
  const last = current.steps.findLast((step) => step.part !== undefined && step.part !== 'opinion');
  const read = last ? await readChat(current, last) : { room: current, extra: null };
  // The same words must not count twice, when the chat was read before.
  const known = new Set(says.flatMap(({ extra }) => extra ?? []));
  const heard: Said = { ...said, extra: (read.extra ?? []).filter((text) => !known.has(text)), unread: read.extra === null };
  return saveRoom({ ...read.room, says: says.map((item) => (item === said ? heard : item)) });
}

/** What was written in a chat after its last answer, once it looks the same twice. */
async function readChat(room: Room, last: Step): Promise<{ room: Room; extra: string[] | null }> {
  if (!last.chatId) return { room, extra: null };
  let current = room;
  const open = room.tabs[last.chat];
  if (open !== undefined && !(await chrome.tabs.get(open).catch(() => null))) {
    current = { ...room, tabs: Object.fromEntries(Object.entries(room.tabs).filter(([chat]) => chat !== last.chat)) };
  }
  if (current.tabs[last.chat] === undefined) current = await openChat(current, last);
  const tab = current.tabs[last.chat];
  let before = '';
  for (const end = Date.now() + READ_MS; tab !== undefined && Date.now() < end && !stopRequested.has(room.id); await sleep(1_000)) {
    const extra = (await tell(tab, { chat: 'read', room: room.id, turn: last.turn }).catch(() => null)) as ReadReply;
    if (extra && JSON.stringify(extra) === before) return { room: current, extra };
    before = extra ? JSON.stringify(extra) : '';
  }
  return { room: current, extra: null };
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
  let tab = current.tabs[step.chat];
  if (tab === undefined) return 'closed';

  const order: ChatOrder = {
    chat: 'deliver', room: room.id, turn, text: step.sent,
    hasHistory: step.chatId !== null || step.phase === 'sent',
    startedChat: isFirstOfChat(room, step) ? step.chatId : null,
    askCode: step.codeAskedAgain ? promptsIn(room.language).codeAgain(`RT-${room.id}-${turn}-done`) : null,
    askAnswer: step.unanswered ? promptsIn(room.language).answerAgain(`RT-${room.id}-${turn}-done`) : null,
    minutes: answerMinutes(room, step),
    deep: isDeep(room, step),
    acceptAsIs: step.acceptAsIs,
    wasSent: step.phase === 'sent',
    wasStuck: Boolean(step.refreshed),
  };
  let isSilent = false;
  for (const isLast of [false, true]) {
    let silences = 0;
    for (const end = Date.now() + LOAD_MS; Date.now() < end && !stopRequested.has(room.id); await sleep(500)) {
      const problem: unknown = await tell(tab, order).then(() => null, (error: unknown) => error);
      if (!problem) return current;
      isSilent = problem instanceof Silent;
      if (isSilent && (silences += 1) >= MOST_SILENT) break;
      if (!(await chrome.tabs.get(tab).catch(() => null))) return 'closed';
    }
    if (isLast || stopRequested.has(room.id)) continue;
    if (isSilent && (step.chatId || step.phase === 'planned')) {
      current = await openAgain(current, step);
      tab = current.tabs[step.chat];
      if (tab === undefined) return 'closed';
    } else await refresh(current, step);
  }
  return stopRequested.has(room.id) ? current : 'unknown';
}

/** Without the address of its chat, a message that was sent would be lost. */
const canRefresh = (room: Room, step: Step, problem: PauseReason): boolean =>
  (STUCK.includes(problem) || (problem === 'no-code' && !step.codeAskedAgain && (step.refreshed ?? 0) < (room.tool === 'research' ? LOOKS : 1)))
  && (step.chatId !== null || step.phase === 'planned' || CHATBOTS.find((item) => item.id === step.chatbot)!.forgetsUnanswered) && (step.refreshed ?? 0) < mostRefreshes(room);

async function refresh(room: Room, step: Step): Promise<void> {
  const { newChatUrl, chatUrl } = CHATBOTS.find((item) => item.id === step.chatbot)!;
  await chrome.tabs.update(room.tabs[step.chat]!, { url: step.chatId ? chatUrl(step.chatId) : newChatUrl }).catch(() => {});
  // The old page must not take the next order.
  await sleep(2_000);
  // Loading it again was not enough: some pages start to draw only when they are seen, so it is shown for a moment.
  if (step.refreshed !== SHOWN_AT) return;
  const tab = await chrome.tabs.get(room.tabs[step.chat]!).catch(() => null);
  const [before] = tab ? await chrome.tabs.query({ active: true, windowId: tab.windowId }) : [];
  if (!tab?.id || !before?.id || before.id === tab.id) return;
  await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
  await sleep(4_000);
  // The user may have gone somewhere else meanwhile.
  if ((await chrome.tabs.get(tab.id).catch(() => null))?.active) await chrome.tabs.update(before.id, { active: true }).catch(() => {});
}

class Silent extends Error {}

/** A page that hangs never answers, and everything else would wait for it. */
const inTime = <T>(work: Promise<T>): Promise<T> =>
  Promise.race([work, sleep(SILENT_MS).then((): never => { throw new Silent(); })]);

const tell = (tab: number, order: ChatOrder): Promise<unknown> => inTime(chrome.tabs.sendMessage(tab, order));

/** A page that hangs does not load again either: its chat goes to a new tab. */
async function openAgain(room: Room, step: Step): Promise<Room> {
  const { [step.chat]: old, ...tabs } = room.tabs;
  await inTime(chrome.tabs.remove(old!)).catch(() => {});
  return openChat({ ...room, tabs }, step);
}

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
    if (order.order === 'skip-limits') {
      await setSkip(order.on);
      // Those that waited for the next day can go now.
      if (order.on) for (const room of await loadRooms()) if (room.status === 'paused' && room.pauseReason === 'day-limit') await goOn(room);
      return null;
    }
    const room = await loadRoom(order.id);
    if (!room) return null;
    if (order.order === 'continue') await goOn(room);
    else if (order.order === 'say') await say(room, order);
    else if (order.order === 'look') await lookAgain(room, order.turn);
    else if (order.order === 'asks') await saveRoom({ ...room, asks: order.text.trim() });
    else if (order.order === 'most-topics') await saveRoom({ ...room, limits: { ...room.limits, rounds: order.most } });
    else if (order.order === 'topic') {
      const { rounds } = room.limits;
      await saveRoom({ ...room, limits: { ...room.limits, rounds: Math.min(NO_MAXIMUM, rounds + 1) }, asks: joined(room.asks, fill(ROOM_TEXTS[room.language].addTopic, { topic: order.text.trim() })) });
    } else if (order.order === 'leave-topics') await leaveTopics(room);
    else if (order.order === 'guest') await setGuest(room, order);
    else if (order.order === 'stops-each') await saveRoom({ ...room, stopsEach: order.on });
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

const joined = (...texts: (string | undefined)[]): string => texts.filter(Boolean).join('\n\n');

/** The user talks with the lead of a research, or says that it can go on: also when it was stopped or finished. */
async function say(entry: Room, order: Extract<RoomOrder, { order: 'say' }>): Promise<void> {
  if (entry.tool !== 'research') return;
  const text = order.text.trim();
  const isHeldUp = entry.status === 'paused' && entry.pauseReason !== 'questions' && entry.pauseReason !== 'review';
  if (entry.status === 'running' || entry.status === 'waiting' || isHeldUp) {
    // Somebody is answering: it waits for its turn.
    if (text) await saveRoom({ ...entry, asks: joined(entry.asks, text) });
    return;
  }
  // With nothing new to say, the answers that were on their way are read from their chats and not asked again.
  if (entry.status === 'stopped' && order.kind === 'go' && !text && order.more === undefined && !entry.steps.every(isAnswered)) return goOn(entry);
  // Its text may be only in the storage.
  const room = await wholeRoom(entry).catch(() => null);
  if (!room) return;
  stopRequested.delete(room.id);
  // What had no answer is asked again.
  const steps = room.steps.filter(isAnswered);
  const end = steps.at(-1);
  // Said before, and never sent.
  const before = room.says?.find((item) => item.turn === end?.turn)?.text;
  // What waited goes with it. An open talk does not take it: it is for the research.
  const words = joined(before, order.kind === 'go' ? room.asks : '', text);
  const said: Said[] = end ? [{ turn: end.turn, text: words, kind: order.kind, extra: null }] : [];
  // Before the first answer there is nobody to talk with.
  const asks = !end ? joined(room.asks, text) : order.kind === 'go' ? '' : room.asks;
  const topics = order.kind === 'go' ? order.topics : undefined;
  // What the user says can be one more topic.
  const more = order.kind !== 'go' ? undefined : topics ? topics.length + (words ? 1 : 0) : order.more;
  const rounds = more !== undefined ? Math.min(NO_MAXIMUM, startedTopics({ ...room, steps }).length + more) : room.limits.rounds;
  await saveRoom({
    ...(topics ? withoutExtra({ ...room, steps }, topics) : room), steps, asks,
    // A message that was stopped can be in the chat already: with other words, it needs another number.
    ...(words && { lastTurn: Math.max(room.lastTurn ?? 0, ...room.steps.map((step) => step.turn)) }), says: [...(room.says ?? []).filter((item) => item.turn !== end?.turn), ...said],
    limits: { ...room.limits, rounds }, usedMs: 0, status: 'waiting', pauseReason: null, resumeAt: null,
  });
  await startWaiting();
}

/** The topics that were proposed over the maximum leave the list. */
const withoutExtra = (room: Room, wanted: string[] = []): Room => ({
  ...room, leftOut: [...(room.leftOut ?? []), ...progressOf(room).extra.filter(({ id }) => !wanted.includes(id)).map(({ id }) => ({ id, turn: room.steps.at(-1)!.turn }))],
});

async function leaveTopics(entry: Room): Promise<void> {
  const room = entry.tool === 'research' && entry.status === 'done' && (await wholeRoom(entry).catch(() => null));
  if (room) await saveRoom(withoutExtra(room));
}

/** The user removes a chatbot or brings it back. If somebody waited only for it, the research goes on. */
async function setGuest(room: Room, order: GuestChange): Promise<void> {
  const dropped = droppedSteps(room, order);
  const tabs = { ...room.tabs };
  for (const { chat } of dropped) {
    const tab = tabs[chat];
    delete tabs[chat];
    if (tab === undefined) continue;
    await tell(tab, { chat: 'stop' }).catch(() => {});
    await chrome.tabs.remove(tab).catch(() => {});
  }
  const next = await saveRoom({ ...changeGuest(room, order), tabs });
  const open = next.steps.filter((step) => !isAnswered(step));
  const wasWhy = dropped.some((step) => step.problem !== null) || (dropped.length > 0 && open.length === 0);
  if (next.status === 'paused' && wasWhy && open.every((step) => step.problem === null)) return goOn(next);
  await rest(next);
  await startWaiting();
}

/** The user asks to look again at a message: its page may have stopped, or show less than the chat has. */
async function lookAgain(room: Room, turn: number): Promise<void> {
  const step = room.steps.find((item) => item.turn === turn);
  if (!step || isAnswered(step) || step.queued || (!step.chatId && step.phase !== 'planned')) return;
  const next = changeStep(room, turn, { refreshed: Math.max(1, step.refreshed ?? 0), acceptAsIs: false, codeAskedAgain: false });
  if (room.status === 'paused') return goOn({ ...next, steps: next.steps.map((item) => (item.turn === turn ? { ...item, problem: 'unknown' } : item)) }, turn);
  if (room.status !== 'running' || room.tabs[step.chat] === undefined) return;
  await saveRoom(next);
  await refresh(next, { ...step, refreshed: 1 });
  await give(next, turn);
}

/** `looks`: a message whose page must be loaded again. */
async function goOn(entry: Room, looks?: number): Promise<void> {
  const wasStopped = entry.status === 'stopped';
  if (entry.status !== 'paused' && !wasStopped) return;
  // The text of a stopped room may be only in the storage.
  const room = await wholeRoom(entry).catch(() => null);
  if (!room) return;
  stopRequested.delete(room.id);
  const tabs = { ...room.tabs };
  for (const [chat, tab] of Object.entries(tabs)) if (!(await chrome.tabs.get(tab).catch(() => null))) delete tabs[chat];
  // Nobody knows the chat of this one, and the user was told that it is asked again.
  const isLost = (step: Step): boolean => wasStopped && step.phase !== 'planned' && step.chatId === null;
  const isAgain = (step: Step): boolean => !isAnswered(step) && (isLost(step) || step.problem === 'unsure' || step.problem === 'no-answer' || step.problem === 'limit' || (step.problem === 'too-long' && step.chatId === null)) && isFirstOfChat(room, step);
  for (const { chat } of room.steps.filter((step) => isAgain(step) || step.turn === looks)) {
    if (tabs[chat] !== undefined) await chrome.tabs.remove(tabs[chat]).catch(() => {});
    delete tabs[chat];
  }
  const steps = room.steps.map((step): Step => {
    if (isAnswered(step)) return step;
    // It waits for its chatbot again, which may be busy with another room now.
    if (step.problem === null && !isLost(step)) return { ...step, queued: true };
    // The user looked, and accepts that the message is sent again, in a new chat.
    if (isAgain(step)) return { ...step, queued: true, refreshed: 0, phase: 'planned', chatId: null, codeAskedAgain: false, problem: null };
    const change: Partial<Step> =
      // Looking at the same answer again would only pause again.
      step.problem === 'no-code' && !wasStopped ? { acceptAsIs: true }
      : step.problem === 'limit' ? { unanswered: true }
      : { codeAskedAgain: false };
    return { ...step, ...change, queued: true, refreshed: step.turn === looks ? 1 : 0, problem: null };
  });
  // Only a pause shows the warning, so only then the user accepts it.
  const allowed = wasStopped ? [] : room.steps.filter((step) => step.problem === 'warning').map((step) => step.chatbot);
  if (allowed.length) await saveWarned((await loadWarned()).filter((id) => !allowed.includes(id)));
  const usedMs = wasStopped || room.pauseReason === 'timeout' ? 0 : room.usedMs;
  await saveRoom({ ...room, tabs, steps, usedMs, status: 'waiting', pauseReason: null, resumeAt: null });
  await setResumeAlarm();
  await startWaiting();
}

/** Returns true when the event was taken, so the chat page can stop repeating it. */
export function handleEvent(event: ChatEvent, tabId: number | undefined): Promise<boolean | null> {
  // The page draws what is growing by itself.
  if (event.event === 'alive' || event.event === 'growing') return Promise.resolve(true);
  return inOrder(async () => {
    let room = await loadRoom(event.room);
    const step = room?.steps.find((item) => item.turn === event.turn);
    if (event.event === 'sending') return maySend(room, step, tabId);
    if (!room || !step || room.tabs[step.chat] !== tabId || isAnswered(step)) return true;
    // An answer that arrives during a pause is kept; the room goes on when the user says so.
    if (room.status !== 'running' && room.status !== 'paused') return true;

    const chatId = event.chatId ?? step.chatId;
    if (event.event === 'sent') {
      await saveRoom(changeStep(room, step.turn, { phase: 'sent', chatId, unanswered: false, mode: event.isNew || step.mode === undefined ? event.mode : step.mode }));
      return true;
    }

    const { result } = event;
    if (result.outcome !== 'answered' && result.notice) room = await saveRoom(addNotice(room, step.chatbot, result.notice));
    // A second opinion that could not be given gets another chance, in a new chat, and then the research goes on without it.
    const isOpinion = step.part === 'opinion';
    const canRestart = !step.isSecondChat && isFirstOfChat(room, step) && room.status === 'running';
    if (canRestart && result.outcome === 'answered' && result.code === 'blocked' && isOpinion) {
      await startAgain(room, step);
    } else if (result.outcome === 'answered') {
      const { text, topics } = step.part === 'chat' ? readGo(result.text) : { text: result.text, topics: [] };
      const answered = changeStep(room, step.turn, {
        phase: 'answered', chatId, problem: null, answer: text, ...(topics.length && { goes: topics.length }), code: result.code, copies: result.copies,
        endedAt: new Date().toISOString(), sent: TOOLS[room.tool].record?.(step.sent) ?? step.sent,
      });
      if (room.status === 'paused') await saveRoom(answered);
      else if (result.code === 'blocked' && !isOpinion) await pause(answered, 'blocked');
      else {
        // Nobody writes again in the chat of an opinion, and its tab takes memory.
        const { [step.chat]: over, ...tabs } = room.tabs;
        const isOver = isOpinion && over !== undefined;
        await rest(await saveRoom(isOver ? { ...answered, tabs } : answered));
        if (isOver) await chrome.tabs.remove(over).catch(() => {});
        await startWaiting();
      }
    } else if (room.status === 'paused') {
      // Already waiting for the user, who will find this problem too when going on.
      if (result.outcome === 'warning') await warn(step.chatbot);
    } else if (result.isShort && step.refreshed && canRestart && !step.codeAskedAgain) {
      // Its page was loaded again and says the same: it refused, which another chat often does not.
      await startAgain(room, step);
    } else if (!(result.isShort && step.isSecondChat && step.refreshed) && canRefresh(room, { ...step, chatId }, result.outcome)) {
      const next = await saveRoom(changeStep(room, step.turn, {
        chatId, refreshed: (step.refreshed ?? 0) + 1,
        // Gemini can go back to an empty page and lose the message.
        ...(chatId === null && { phase: 'planned' }),
      }));
      await refresh(next, next.steps.find((item) => item.turn === step.turn)!);
      await give(next, step.turn);
      await startWaiting();
    } else if (result.outcome === 'no-code' && !step.codeAskedAgain) {
      await give(await saveRoom(changeStep(room, step.turn, { chatId, codeAskedAgain: true })), step.turn);
      await startWaiting();
    } else if (canGoWithout(step, result.outcome)) {
      await rest(await goWithout(changeStep(room, step.turn, { chatId }), step));
      await startWaiting();
    } else {
      const shapes = [...room.shapes, ...(result.shape ? [result.shape] : [])].slice(-MAX_SHAPES);
      if (result.outcome === 'limit' && isOpinion) {
        await rest(await meetLimit({ ...changeStep(room, step.turn, { chatId }), shapes }, step, result.ends));
        await startWaiting();
        return true;
      }
      if (result.outcome === 'warning') await warn(step.chatbot);
      await pause({ ...changeStep(room, step.turn, { chatId, problem: result.outcome }), shapes }, result.outcome, result.ends);
    }
    return true;
  });
}

/** The same message, in a new chat. */
async function startAgain(room: Room, step: Step): Promise<void> {
  const { [step.chat]: old, ...tabs } = room.tabs;
  const next = await saveRoom({ ...changeStep(room, step.turn, { phase: 'planned', chatId: null, refreshed: 0, codeAskedAgain: false, isSecondChat: true }), tabs });
  await chrome.tabs.remove(old!).catch(() => {});
  await give(next, step.turn);
}

async function maySend(room: Room | null, step: Step | undefined, tabId: number | undefined): Promise<boolean | null> {
  if (!room || !step || room.tabs[step.chat] !== tabId || room.status !== 'running' || isAnswered(step) || stopRequested.has(room.id)) return false;
  const pace = await takeTurn(step.chatbot);
  // The page asks again in a moment.
  if (pace === 'wait') return null;
  if (pace !== 'go') {
    await pause(changeStep(room, step.turn, { problem: 'day-limit' }), 'day-limit', pace);
    return false;
  }
  // A first message goes to a new chat, also when the site lost the chat that it had.
  if (step.phase === 'planned' || (isFirstOfChat(room, step) && !step.codeAskedAgain)) {
    await saveRoom(changeStep(room, step.turn, { phase: 'sending', chatId: isFirstOfChat(room, step) ? null : step.chatId, mode: undefined }));
  }
  return true;
}

/** Called by the alarm and when Chrome opens: goes on after an interruption, and enforces the time limit. */
export function wakeUp(): Promise<void> {
  return inOrder(async () => {
    for (const paused of await loadRooms()) if (paused.status === 'paused' && paused.resumeAt && paused.resumeAt <= Date.now()) await goOn(paused);
    await setResumeAlarm();
    for (const { id } of (await loadRooms()).filter((room) => room.status === 'running')) {
      // What happened to the one before can change this one.
      const room = await loadRoom(id);
      if (room?.status !== 'running') continue;
      const late = room.steps.filter((step) => !isAnswered(step));
      if (isOverTime(room, Date.now()) && late.length > 0 && late.every((step) => (!step.queued || isLimited(step)) && canGoWithout(step, 'timeout'))) {
        let next = room;
        for (const step of late) next = await goWithout(next, step);
      } else if (isOverTime(room, Date.now())) {
        for (const tab of Object.values(room.tabs)) await tell(tab, { chat: 'stop' }).catch(() => {});
        await pause(room, 'timeout');
      } else await giveAgain(room);
    }
    await startWaiting();
  });
}
