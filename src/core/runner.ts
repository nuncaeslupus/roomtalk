/**
 * Runs the room from the background. Chrome can stop this code at any moment, so it keeps
 * nothing important in memory: each event reads the room, changes it and saves it.
 */
import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { ChatEvent, ChatOrder, RoomOrder, ScreenArea } from '../shared/messages.ts';
import { resultOf, type Batch } from './batch.ts';
import { PROMPTS } from './prompts.ts';
import { addStep, createRoom, type PauseReason, type Room, type Step } from './room.ts';

export const ROOM_KEY = 'room';
export const BATCH_KEY = 'batch';
const WAKE_ALARM = 'wake';
const LIMIT_ALARM = 'limit';
const LOAD_MS = 45_000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** One change at a time, in order. */
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

/** Raised at once by a stop, so that work already in the queue sends nothing more. */
let stopRequested = false;

async function load(): Promise<Room | null> {
  return ((await chrome.storage.local.get(ROOM_KEY))[ROOM_KEY] as Room | undefined) ?? null;
}

async function save(room: Room): Promise<Room> {
  await chrome.storage.local.set({ [ROOM_KEY]: room });
  if (room.status !== 'running') await chrome.alarms.clearAll();
  return room;
}

async function loadBatch(): Promise<Batch | null> {
  return ((await chrome.storage.local.get(BATCH_KEY))[BATCH_KEY] as Batch | undefined) ?? null;
}

/** Saves a finished room with its result in one write, then opens the next one if any is left. */
async function finish(room: Room): Promise<Room> {
  const batch = (await loadBatch())!;
  const results = [...batch.results, resultOf(room)];
  await chrome.storage.local.set({ [ROOM_KEY]: room, [BATCH_KEY]: { ...batch, results } });
  return results.length < batch.total ? startNext() : save(room);
}

async function startNext(): Promise<Room> {
  const { request, area } = (await loadBatch())!;
  const old = await load();
  const started = await save(createRoom(request));
  await setAlarms(started);
  for (const tab of Object.values(old?.tabs ?? {})) await chrome.tabs.remove(tab).catch(() => {});
  return deliver(await openChats(started, area));
}

function changeStep(room: Room, change: Partial<Step>): Room {
  return { ...room, steps: room.steps.with(-1, { ...room.steps.at(-1)!, ...change }) };
}

const pause = (room: Room, pauseReason: PauseReason): Promise<Room> => 
  save({ ...room, status: 'paused', pauseReason, pauses: [...room.pauses, pauseReason] });

async function setAlarms(room: Room): Promise<void> {
  await chrome.alarms.create(WAKE_ALARM, { periodInMinutes: 0.5 });
  await chrome.alarms.create(LIMIT_ALARM, { delayInMinutes: room.limits.minutes });
}

export function handleOrder(order: RoomOrder): Promise<Room | null> {
  stopRequested = order.order === 'stop';
  return inOrder(async () => {
    const room = await load();
    if (order.order === 'start') {
      if (room?.status === 'running') return room;
      const batch: Batch = { request: order.request, area: order.area, total: order.rooms, results: [] };
      await chrome.storage.local.set({ [BATCH_KEY]: batch });
      return startNext();
    }
    if (!room) return null;
    if (order.order === 'stop') {
      if (room.status !== 'running' && room.status !== 'paused') return room;
      const tab = room.tabs[room.steps.at(-1)!.chatbot];
      if (tab !== undefined) await tell(tab, { chat: 'stop' }).catch(() => {});
      const stopped: Room = { ...room, status: 'stopped', pauseReason: null };
      // Also ends the test of many rooms: nothing may open after a stop.
      const batch = await loadBatch();
      if (batch) {
        const results = [...batch.results, resultOf(stopped)];
        await chrome.storage.local.set({ [BATCH_KEY]: { ...batch, results, total: results.length } });
      }
      return save(stopped);
    }
    if (room.status !== 'paused') return room;
    if (order.order === 'skip') return finish({ ...room, status: 'stopped', pauseReason: null });
    // Looking at the same answer again would only pause again.
    const change = room.pauseReason === 'no-code' ? { acceptAsIs: true } : { codeAskedAgain: false };
    const running = await save(changeStep({ ...room, status: 'running', pauseReason: null }, change));
    await setAlarms(running);
    return deliver(running);
  });
}

/** Returns true when the event was taken, so the chat page can stop repeating it. */
export function handleEvent(event: ChatEvent, tabId: number | undefined): Promise<boolean> {
  return inOrder(async () => {
    const room = await load();
    const step = room?.steps.at(-1);
    if (!room || !step || room.status !== 'running') return true;
    if (room.id !== event.room || step.turn !== event.turn || room.tabs[step.chatbot] !== tabId) return true;
    if (step.phase === 'answered' || event.event === 'alive') return true;

    if (event.event === 'sent') {
      await save(changeStep(room, { phase: 'sent', chatId: event.chatId }));
      return true;
    }

    const { result } = event;
    const known = changeStep(room, { chatId: event.chatId ?? step.chatId });
    if (result.outcome === 'answered') {
      const answered = changeStep(known, {
        phase: 'answered', answer: result.text, code: result.code, endedAt: new Date().toISOString(),
      });
      if (result.code === 'blocked') await pause(answered, 'blocked');
      else {
        const next = addStep(answered);
        await (next.status === 'done' ? finish(next) : deliver(await save(next)));
      }
    } else if (result.outcome === 'no-code' && !step.codeAskedAgain) {
      await deliver(await save(changeStep(known, { codeAskedAgain: true })));
    } else {
      await pause(known, result.outcome);
    }
    return true;
  });
}

/** Called by the alarms: goes on after Chrome stopped this code, and enforces the time limit. */
export function handleAlarm(name: string): Promise<unknown> {
  return inOrder(async () => {
    const room = await load();
    // Stopped by Chrome between two rooms of a test: the alarms are still there.
    if (room?.status === 'done' || room?.status === 'stopped') {
      const batch = await loadBatch();
      return batch && batch.results.length < batch.total ? startNext() : undefined;
    }
    if (room?.status !== 'running') return;
    if (name === LIMIT_ALARM) await pause(room, 'timeout');
    else await deliver(room);
  });
}

/** Gives the current message to its chat. The chat page never sends the same one twice. */
async function deliver(room: Room): Promise<Room> {
  const step = room.steps.at(-1)!;
  if (room.status !== 'running' || stopRequested) return room;
  const tab = room.tabs[step.chatbot];
  if (tab === undefined) return pause(room, 'closed');

  const ready = step.phase === 'planned' ? await save(changeStep(room, { phase: 'sending' })) : room;
  const order: ChatOrder = {
    chat: 'deliver', room: room.id, turn: step.turn, text: step.sent,
    hasHistory: room.steps.some((item) => item.chatbot === step.chatbot && item.phase === 'answered') || step.phase === 'sent',
    askCode: step.codeAskedAgain ? PROMPTS[room.language].codeAgain(`RT-${room.id}-${step.turn}-done`) : null,
    acceptAsIs: step.acceptAsIs,
  };
  for (const end = Date.now() + LOAD_MS; Date.now() < end && !stopRequested; await sleep(500)) {
    if (await tell(tab, order).then(() => true, () => false)) return ready;
    if (!(await chrome.tabs.get(tab).catch(() => null))) return pause(ready, 'closed');
  }
  return stopRequested ? ready : pause(ready, 'unknown');
}

const tell = (tab: number, order: ChatOrder): Promise<unknown> => chrome.tabs.sendMessage(tab, order);

/** One window per chat, side by side: Chrome slows down pages that nobody can see. */
async function openChats(room: Room, area: ScreenArea): Promise<Room> {
  const tabs: Room['tabs'] = {};
  const width = Math.floor(area.width / room.chatbots.length);
  for (const [index, id] of room.chatbots.entries()) {
    const url = CHATBOTS.find((item) => item.id === id)!.newChatUrl;
    const place = { width, height: area.height, left: area.left + index * width, top: area.top };
    const opened = await chrome.windows.create({ url, ...place }).catch(() => chrome.windows.create({ url }));
    tabs[id as ChatbotId] = opened?.tabs?.[0]?.id;
  }
  return save({ ...room, tabs });
}
