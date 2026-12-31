/** How much Roomtalk uses each account. What is over the limits waits; nothing here tries to look like a person. */
import { DAY_MAX, GAP_MS } from '#pace';
import type { ChatbotId } from '../shared/chatbots.ts';

const KEY = 'sent';
const DAY_MS = 24 * 60 * 60_000;

const SKIP_KEY = 'skipLimits';

export const skipsLimits = async (): Promise<boolean> => (await chrome.storage.local.get(SKIP_KEY))[SKIP_KEY] === true;
export const setSkip = (on: boolean): Promise<void> => chrome.storage.local.set({ [SKIP_KEY]: on });

export type Sent = Partial<Record<ChatbotId, number[]>>;

/** `wait`: a moment. A number: when the limit of the day lets the next message go. */
export function paceOf(times: number[], now: number, gap = GAP_MS, most = DAY_MAX): 'go' | 'wait' | number {
  const recent = times.filter((time) => time > now - DAY_MS);
  if (recent.length >= most) return recent.at(-most)! + DAY_MS;
  return now - (recent.at(-1) ?? 0) < gap ? 'wait' : 'go';
}

const load = async (): Promise<Sent> => ((await chrome.storage.local.get(KEY))[KEY] as Sent | undefined) ?? {};

/** Asks for one message, and counts it when it can go. */
export async function takeTurn(chatbot: ChatbotId): Promise<'go' | 'wait' | number> {
  const now = Date.now();
  const sent = await load();
  const times = (sent[chatbot] ?? []).filter((time) => time > now - DAY_MS);
  const pace = (await skipsLimits()) ? 'go' : paceOf(times, now);
  if (pace === 'go') await chrome.storage.local.set({ [KEY]: { ...sent, [chatbot]: [...times, now] } });
  return pace;
}

/** Messages to each chatbot in the last 24 hours. */
export async function usedToday(): Promise<Partial<Record<ChatbotId, number>>> {
  const now = Date.now();
  return Object.fromEntries(Object.entries(await load()).map(([id, times]) => [id, times.filter((time) => time > now - DAY_MS).length]));
}
