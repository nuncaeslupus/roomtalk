/** The visible code that closes every answer: `RT-<room>-<turn>-<status>`. */

export const STATUSES = ['done', 'more', 'repeating', 'blocked'] as const;
export type CodeStatus = (typeof STATUSES)[number];
export type RoomLanguage = 'en' | 'es';

const ROOM_LETTERS = 'abcdefghijklmnopqrstuvwxyz23456789';

export function newRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (byte) => ROOM_LETTERS[byte % ROOM_LETTERS.length]).join('');
}

const REQUEST: Record<RoomLanguage, { start: string } & Record<CodeStatus, string>> = {
  en: {
    start: 'When your answer is complete, end it with a last line that contains only one of these codes, exactly as written:',
    done: 'if nothing important is left to discuss', more: 'if another round would add something useful',
    repeating: 'if the discussion is going round in circles', blocked: 'if you cannot answer',
  },
  es: {
    start: 'Cuando tu respuesta esté completa, termínala con una última línea que contenga solo uno de estos códigos, tal como está escrito:',
    done: 'si no queda nada importante por tratar', more: 'si otra ronda aportaría algo útil',
    repeating: 'si la conversación da vueltas sobre lo mismo', blocked: 'si no puedes responder',
  },
};
const ANSWERED: Record<RoomLanguage, string> = { en: 'if you have answered', es: 'si has respondido' };

/** Only a discussion can need another round: anybody else just says whether they could answer. */
export function withCodeRequest(text: string, room: string, turn: number, language: RoomLanguage, isDiscussion: boolean): string {
  const { start, ...codes } = REQUEST[language];
  const offered = STATUSES.filter((status) => isDiscussion || status === 'done' || status === 'blocked');
  const lines = offered.map((status) => `RT-${room}-${turn}-${status} ${status === 'done' && !isDiscussion ? ANSWERED[language] : codes[status]}`);
  return [`${text}\n\n${start}`, ...lines].join('\n');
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
