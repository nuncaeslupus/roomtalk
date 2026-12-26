/** Rooms in the browser's extension storage, one entry each. */
import type { ChatbotId } from '../shared/chatbots.ts';
import type { Room, Step } from './room.ts';

const PREFIX = 'room:';
/** Milestone 1 kept a single room here. */
const OLD_KEY = 'room';

export const roomKey = (id: string): string => PREFIX + id;

export async function loadRoom(id: string): Promise<Room | null> {
  return ((await chrome.storage.local.get(roomKey(id)))[roomKey(id)] as Room | undefined) ?? null;
}

export async function loadRooms(): Promise<Room[]> {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all).filter(([key]) => key.startsWith(PREFIX)).map(([, room]) => room as Room);
}

export async function saveRoom(room: Room): Promise<Room> {
  const saved = { ...room, updatedAt: new Date().toISOString() };
  await chrome.storage.local.set({ [roomKey(room.id)]: saved });
  return saved;
}

const WARNED_KEY = 'warned';

/** Chatbots whose site showed a warning. No room sends to them until the user allows it. */
export async function loadWarned(): Promise<ChatbotId[]> {
  return ((await chrome.storage.local.get(WARNED_KEY))[WARNED_KEY] as ChatbotId[] | undefined) ?? [];
}

export const saveWarned = (chatbots: ChatbotId[]): Promise<void> => chrome.storage.local.set({ [WARNED_KEY]: chatbots });

export const removeRoom = (id: string): Promise<void> => chrome.storage.local.remove(roomKey(id));

interface OldRoom extends Pick<Room, 'id' | 'language' | 'question' | 'chatbots' | 'status' | 'pauses'> {
  version: 1;
  steps: Omit<Step, 'round' | 'chat' | 'problem' | 'copies' | 'authors'>[];
}

export function fromVersion1(old: OldRoom): Room {
  const createdAt = old.steps[0]!.startedAt;
  return {
    version: 2, id: old.id, tool: 'conversation', language: old.language, question: old.question,
    chatbots: old.chatbots, evaluator: null,
    status: old.status === 'done' ? 'done' : 'stopped', pauseReason: null, pauses: old.pauses, shapes: [],
    limits: { rounds: 2, minutes: 30 }, usedMs: 0, runningSince: null,
    createdAt, updatedAt: old.steps.at(-1)!.endedAt ?? createdAt, archived: false, textAway: false,
    area: { left: 0, top: 0, width: 1200, height: 800 }, tabs: {},
    steps: old.steps.map((step, index) => ({
      ...step, round: Math.floor(index / old.chatbots.length) + 1, chat: step.chatbot, problem: null, copies: 1, authors: null,
      acceptAsIs: step.acceptAsIs ?? false,
    })),
  };
}

export async function moveOldRoom(): Promise<void> {
  const old = (await chrome.storage.local.get(OLD_KEY))[OLD_KEY] as OldRoom | undefined;
  if (!old) return;
  await chrome.storage.local.set({ [roomKey(old.id)]: fromVersion1(old) });
  await chrome.storage.local.remove([OLD_KEY, 'batch']);
}
