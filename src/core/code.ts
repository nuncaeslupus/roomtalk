import { ROOM_TEXTS, type RoomLanguage } from './languages/index.ts';

/** The visible code that closes every answer: `RT-<room>-<turn>-<status>`. */

export const STATUSES = ['done', 'more', 'repeating', 'blocked'] as const;
export type CodeStatus = (typeof STATUSES)[number];

const ROOM_LETTERS = 'abcdefghijklmnopqrstuvwxyz23456789';

export function newRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (byte) => ROOM_LETTERS[byte % ROOM_LETTERS.length]).join('');
}

/** Only a discussion can need another round: anybody else just says whether they could answer. */
export function withCodeRequest(text: string, room: string, turn: number, language: RoomLanguage, isDiscussion: boolean): string {
  const say = ROOM_TEXTS[language];
  const codes: Record<CodeStatus, string> = { done: isDiscussion ? say.codeDone : say.codeAnswered, more: say.codeMore, repeating: say.codeRepeating, blocked: say.codeBlocked };
  const offered = STATUSES.filter((status) => isDiscussion || status === 'done' || status === 'blocked');
  const lines = offered.map((status) => `RT-${room}-${turn}-${status} ${codes[status]}`);
  return [`${text}\n\n${say.codeStart}`, ...lines].join('\n');
}

/**
 * Finds the code of this room and turn and returns the answer without it, or null.
 * Only the last non-empty line counts, so a code quoted inside the answer is ignored.
 */
export function takeCode(answer: string, room: string, turn: number): { status: CodeStatus; text: string } | null {
  const text = answer.trimEnd();
  const start = text.lastIndexOf('\n') + 1;
  // Chatbots sometimes style the line as bold or code, and Markdown escapes its hyphens.
  const line = text.slice(start).replace(/[\s*_`\\]/g, '');
  const status = STATUSES.find((item) => line === `RT-${room}-${turn}-${item}`);
  return status ? { status, text: text.slice(0, start).trimEnd() } : null;
}

/** An answer that is still being written, without the code or the part of it that is already there. */
export const withoutCode = (text: string): string => text.replace(/(^|\s)[\s`*]*RT-[\w\\-]*[`*]*\s*$/, '').trimEnd();
