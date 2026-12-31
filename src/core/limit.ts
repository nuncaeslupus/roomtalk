/** Finds the notice of a site that says that the usage limit was reached, and when it ends. */

const LIMIT = /(limit|límite|quota|cuota)/i;
const REACHED = /(reach|hit|exceed|used up|out of|resets?\b|try again|come back|alcanz|llegado|superad|agotad|restablec|reinici|vuelve a intentar|inténtalo)/i;
const MAX = 400;
const HOUR = 3_600_000;

export const saysLimit = (text: string): boolean => text.length < MAX && LIMIT.test(text) && REACHED.test(text);

const DAYS: string[][] = [['sun', 'dom'], ['mon', 'lun'], ['tue', 'mar'], ['wed', 'mié', 'mie'], ['thu', 'jue'], ['fri', 'vie'], ['sat', 'sáb', 'sab']];
const MONTHS: string[][] = [['jan', 'ene'], ['feb'], ['mar'], ['apr', 'abr'], ['may'], ['jun'], ['jul'], ['aug', 'ago'], ['sep'], ['oct'], ['nov'], ['dec', 'dic']];
const MONTH = `(${MONTHS.flat().join('|')})\\p{L}*`;
const DAY_AFTER = new RegExp(`(?<!\\p{L})${MONTH}\\.?\\s+(\\d{1,2})\\b(?!:|\\s*[ap]\\.?m)`, 'iu');
const DAY_BEFORE = new RegExp(`\\b(\\d{1,2})\\s+(?:de\\s+)?${MONTH}(?!\\p{L})`, 'iu');
const placeOf = (names: string[][], word: string): number => names.findIndex((starts) => starts.some((start) => word.startsWith(start)));

/** When the notice says that the limit ends, in the clock of this computer, or null when it does not say. */
export function limitEnds(text: string, now: Date): number | null {
  const wait = /\b(?:in|en|dentro de)\s+(?:(\d+)\s*(?:days?|días?|d)\b)?[\s,yand]*(?:(\d+)\s*(?:hours?|hrs?|horas?|h)\b)?[\s,yand]*(?:(\d+)\s*(?:minutes?|minutos?|mins?|m)\b)?/i.exec(text);
  if (wait && (wait[1] || wait[2] || wait[3])) return now.getTime() + Number(wait[1] ?? 0) * 24 * HOUR + Number(wait[2] ?? 0) * HOUR + Number(wait[3] ?? 0) * 60_000;

  const clock = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s?m\b/i.exec(text) ?? /\b(\d{1,2}):(\d{2})\b/.exec(text);
  const words: string[] = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const end = new Date(now);
  let hasDay = false;
  // "Jan 3" or "3 de enero", and never the "may" of "you may try".
  const date = DAY_AFTER.exec(text) ?? DAY_BEFORE.exec(text);
  if (date) {
    const [name, day] = /^\d/.test(date[1]!) ? [date[2]!, date[1]!] : [date[1]!, date[2]!];
    const month = placeOf(MONTHS, name.toLowerCase());
    if (month >= 0) {
      end.setMonth(month, Number(day));
      if (end.getTime() < now.getTime() - 24 * HOUR) end.setFullYear(end.getFullYear() + 1);
      hasDay = true;
    }
  }
  if (!hasDay) {
    const weekday = words.map((word) => (/^(sun|mon|tue|wed|thu|fri|sat|dom|lun|mar|mié|mie|jue|vie|sáb|sab)/.test(word) && word.length < 11 ? placeOf(DAYS, word) : -1)).find((day) => day >= 0);
    if (weekday !== undefined) {
      end.setDate(end.getDate() + ((weekday - end.getDay() + 7) % 7));
      hasDay = true;
    } else if (words.includes('tomorrow') || words.includes('mañana')) {
      end.setDate(end.getDate() + 1);
      hasDay = true;
    }
  }
  if (!clock && !hasDay) return null;
  if (clock) {
    const half = clock[3]?.toLowerCase();
    const hour = Number(clock[1]);
    if (hour > 23) return null;
    end.setHours(half ? (hour % 12) + (half === 'p' ? 12 : 0) : hour, Number(clock[2] ?? 0), 0, 0);
  } else end.setHours(23, 59, 0, 0);
  // Without a day it is the next time that the clock says so; a weekday that is over is the one of next week.
  if (end <= now) end.setDate(end.getDate() + (hasDay ? 7 : 1));
  return end.getTime();
}

/**
 * Only looked for when an answer did not come: many sites show a notice and go on with a smaller model.
 * What the user or the chatbot wrote may speak of limits too, so long messages do not count.
 */
export function findLimit(doc: Document, messages: string[], now: Date): { ends: number | null } | null {
  const last = messages.at(-1) ?? '';
  const notices = [...doc.body.querySelectorAll('div, p, span, section, li, h1, h2, h3, h4')]
    .filter((item) => !item.closest('nav, aside, script, style'))
    .map((item) => item.textContent.trim().replace(/\s+/g, ' '))
    .filter((text) => saysLimit(text) && !messages.some((message) => message.length > MAX && message.replace(/\s+/g, ' ').includes(text)));
  if (saysLimit(last)) notices.push(last);
  if (!notices.length) return null;
  const ends = notices.map((text) => limitEnds(text, now)).filter((time) => time !== null);
  return { ends: ends.length ? Math.max(...ends) : null };
}
