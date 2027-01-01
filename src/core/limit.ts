/** Finds the notice of a site that says that the usage limit was reached, and when it ends. */

/** Sites write in the language of their user. English and Mistral's Spanish were seen; the other words are what those languages use for the same. */
const LIMIT = /(limit|limiet|límit|quota|cuota|kontingent|sınır|kota|ліміт|обмежен|batas|giới hạn|hạn mức|सीमा|लिमिट|上限|制限|限制|限额|限額|配额|配額|额度|額度|한도|제한)/i;
const REACHED = new RegExp([
  'reach|hit|exceed|used up|out of|resets?\\b|try again|come back',
  'alcanz|llegado|superad|agotad|restablec|reinici|vuelve a intentar|inténtalo',
  'assoli|arribat|superat|esgota|exhauri|restabli', 'erreicht|aufgebraucht|ausgeschöpft|überschritten|zurückgesetzt',
  'attein|dépass|épuis|réinitialis', 'raggiunt|esaurit|ripristin|reimpost', 'atingi|alcanç|excedi|esgot|redefini|repost',
  'bereikt|overschreden|opgebruikt|gereset|hersteld', 'osiągn|przekrocz|wyczerp|wykorzyst|odnowi|zresetuj', 'досяг|перевищ|вичерп|оновит|скине|скинут',
  'ulaş|aştı|aşıldı|doldu|tüken|sıfırlan|yenilen', 'mencapai|tercapai|melebihi|habis|direset|diatur ulang', 'đã đạt|đã hết|vượt|đặt lại',
  'पहुँच|पहुंच|पूरी|समाप्त|खत्म|ख़त्म|रीसेट|पार कर', '達し|超え|到達|使い切|リセット', '도달|초과|소진|모두 사용|재설정|초기화',
  '达到|已达|用完|用尽|超过|超出|重置', '達到|已達|用盡|超過|重設',
].join('|'), 'i');
/** Mistral speaks of messages that are over, and never of a limit. */
const MESSAGES = '(?:messages?|requests?|credits|prompts|mensajes?|missatges?|nachrichten|messaggi|mensagens|mensagem|berichten|wiadomości|повідомлен\\p{L}*|mesaj\\p{L}*|pesan|tin nhắn|संदेश|मैसेज|メッセージ|메시지|消息|訊息)';
const OVER = [
  'out of', 'used (?:up )?(?:all )?(?:of )?your', 'too many', 'too frequent(?:ly)?', 'agotad[oa]s?', 'demasiad[oa]s',
  'esgotat', 'exhaurit', 'aufgebraucht', 'verbraucht', 'ausgeschöpft', 'épuisé', "n['’]avez plus de", "n['’]as plus de", 'esaurit[oi]', 'finito',
  'esgot\\p{L}+', 'opgebruikt', 'verbruikt', 'wyczerp\\p{L}+', 'wykorzyst\\p{L}+', 'zużył\\p{L}+', 'вичерп\\p{L}+', 'використали', 'закінчилися',
  'tükendi', 'tükettin\\p{L}*', 'bitti', 'kalmadı', 'doldu', 'habis', 'kehabisan', 'đã hết', 'समाप्त', 'खत्म', 'ख़त्म',
  '使い切\\p{L}*', 'なくなりました', '소진\\p{L}*', '모두 사용\\p{L}*', '다 사용\\p{L}*', '用完', '用尽', '用盡', '耗尽', '耗盡',
].join('|');
const NEAR = '[^.!?\\n。]{0,40}';
const beside = (words: string): RegExp => new RegExp(`(?<!\\p{L})(?:${words})${NEAR}${MESSAGES}|${MESSAGES}${NEAR}(?:${words})`, 'iu');
const NO_MESSAGES = beside(OVER);
/** An empty list says this too, so it only counts with the time when there are more. */
const NONE = beside('no|no te quedan|no tienes|sin|sense|no et queden|keine|plus de|non hai più|nessun|não tem|não há|sem|geen|brak|немає|kalmadı|không còn|hết|残っていません|ありません|없습니다|没有|沒有');
/** The chat is full, or the site goes on by other means: waiting changes nothing. */
const SIZE = '(?:length|character|longitud|caracter|caràcter|llargada|länge|zeichen|longueur|caractère|lunghezza|caratter|comprimento|lengte|tekens|długoś|znaków|довжин|символ|uzunlu|karakter|panjang|độ dài|ký tự|लंबाई|長さ|文字|길이|글자|长度|長度|字符|字元)\\p{L}*';
const NO_WAIT = new RegExp(`${SIZE}.{0,12}${LIMIT.source}|${LIMIT.source}.{0,12}${SIZE}|(?:conversation|chat) limit|continuing with|now using credits`, 'iu');
const MAX = 400;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const saysLimit = (text: string): boolean =>
  text.length < MAX && !NO_WAIT.test(text) && ((LIMIT.test(text) && REACHED.test(text)) || NO_MESSAGES.test(text) || (NONE.test(text) && limitEnds(text, new Date()) !== null));

/** The languages of the page of Roomtalk. */
const LANGUAGES = ['en', 'es', 'ca', 'de', 'fr', 'it', 'pt-BR', 'pt-PT', 'nl', 'pl', 'uk', 'tr', 'id', 'vi', 'hi', 'ja', 'ko', 'zh-CN', 'zh-TW'];
/** A word ends before a space or a sign, but these scripts leave none. */
const JOINED = '[\\p{Script=Han}\\p{Script=Hangul}\\p{Script=Hiragana}]';
const END = `(?:(?<=${JOINED})|(?!\\p{L}))`;
const named = (names: Iterable<string>): string => [...new Set(names)].sort((a, b) => b.length - a.length).map((name) => name.replace(/[.\\]/g, '\\$&')).join('|');

const unit = (words: string): string => `(?:(\\d+)\\s*(?:${words})${END})?`;
const AND = '[\\s,]*(?:(?:and|und|et|en|e|y|i|oraz|та|і|ve|dan|và|और)\\s)?\\s*';
const SPAN = [
  unit('days?|días?|dies|dias?|d|tag(?:en|e)?|jours?|giorn[oi]|dag(?:en)?|dni|dzień|день|дні|днів|gün|hari|ngày|दिन|日|天|일'),
  unit('hours?|hrs?|hor[ae]s?|h|std\\.?|stunden?|heures?|or[ae]|uur|uren|godzin\\p{L}*|годин\\p{L}*|saat|jam|giờ|घंटे|घंटा|घंटों|時間|小时|小時|시간'),
  unit('minut\\p{L}*|minuut|mins?|m|хвилин\\p{L}*|dakika|dk|menit|phút|मिनट|分钟|分鐘|分|분'),
].join(AND);
const SPAN_AFTER = new RegExp(`(?<!\\p{L})(?:in|en|em|dans|dentro de|d['’]aquí a|tra|fra|over(?=\\s+\\d+\\s*(?:uur|uren|minuut|minuten|dag))|za|через|dalam|sau|wait|espera)\\s+${SPAN}`, 'giu');
// "3点30分后" and "1月3日后" are a time and a date.
const SPAN_BEFORE = new RegExp(`(?<![\\d:點点时時시月월]\\s?)(?=\\d)${SPAN}\\s*(?:後|后|후|sonra|içinde|में)`, 'giu');

/** How long the notice says to wait, or null. */
function spanIn(text: string): number | null {
  for (const match of [...text.matchAll(SPAN_AFTER), ...text.matchAll(SPAN_BEFORE)]) {
    const [, days, hours, minutes] = match;
    if (days || hours || minutes) return Number(days ?? 0) * 24 * HOUR + Number(hours ?? 0) * HOUR + Number(minutes ?? 0) * MINUTE;
  }
  return null;
}

interface Names { days: Map<string, number>; months: Map<string, number>; tomorrow: RegExp; day: RegExp; dayAfter: RegExp; dayBefore: RegExp }
let names: Names | null = null;

/** The names of days and months, as this browser writes them in each language. Only made when there is a notice. */
function namesOf(): Names {
  if (names) return names;
  const days = new Map<string, number>();
  const months = new Map<string, number>();
  const tomorrow: string[] = [];
  const add = (known: Map<string, number>, name: string, value: number): void => {
    const word = name.toLowerCase().replace(/\.$/, '');
    if (/\p{L}/u.test(word) && !/\d/.test(word) && !known.has(word)) known.set(word, value);
  };
  ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].forEach((name, day) => days.set(name, day));
  ['tues', 'thurs'].forEach((name, index) => days.set(name, 2 + 2 * index));
  ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'].forEach((name, day) => days.set(name, day));
  ['周日', '周一', '周二', '周三', '周四', '周五', '周六'].forEach((name, day) => days.set(name, day).set(name.replace('周', '週'), day));
  // After "on", Polish and Ukrainian change the word.
  [['niedzielę', 'неділю'], [], [], ['środę', 'середу'], [], ["п'ятницу", 'п’ятницу', 'пʼятницу'], ['sobotę', 'суботу']].forEach((words, day) => words.forEach((word) => days.set(word, day)));
  for (const language of LANGUAGES) {
    tomorrow.push(new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(1, 'day').toLowerCase());
    // 3 January 2027 was a Sunday. Short names of days are left out, because many are common words: "so", "do", "sam".
    for (let day = 0; day < 7; day++) add(days, new Date(2027, 0, 3 + day).toLocaleDateString(language, { weekday: 'long' }), day);
    for (const style of ['long', 'short'] as const) {
      for (let month = 0; month < 12; month++) {
        // Next to a day, some languages write the month in another way.
        const parts = new Intl.DateTimeFormat(language, { day: 'numeric', month: style }).formatToParts(new Date(2027, month, 1));
        add(months, parts.find(({ type }) => type === 'month')!.value, month);
      }
    }
  }
  // People also write "sept".
  months.set('sept', 8);
  const month = `(${named(months.keys())})`;
  names = {
    days, months,
    tomorrow: new RegExp(`(?<!\\p{L})(?:${named(tomorrow)})${END}`, 'iu'),
    day: new RegExp(`(?:(?<!\\p{L})|(?=${JOINED}))(${named(days.keys())})${END}`, 'iu'),
    dayAfter: new RegExp(`(?<!\\p{L})${month}\\.?\\s+(\\d{1,2})\\b(?!:|\\s*[ap]\\.?\\s?m)`, 'iu'),
    dayBefore: new RegExp(`\\b(\\d{1,2})\\.?\\s+(?:de\\s+|d['’])?${month}(?!\\p{L})`, 'iu'),
  };
  return names;
}

/** "Jan 3", "3 de enero" or "1月3日", and never the "may" of "you may try". */
function dateIn(text: string, { months, dayAfter, dayBefore }: Names): { month: number; day: number } | null {
  const numbers = /(\d{1,2})\s*[月월]\s*(\d{1,2})\s*[日일]/.exec(text);
  if (numbers) return { month: Number(numbers[1]) - 1, day: Number(numbers[2]) };
  const vietnamese = /\b(\d{1,2})\s+(?:tháng|thg)\s+(\d{1,2})/i.exec(text);
  if (vietnamese) return { month: Number(vietnamese[2]) - 1, day: Number(vietnamese[1]) };
  // As Portugal writes it. Without the zero nobody knows which one is the month.
  const short = /\b(\d{1,2})\/0([1-9])\b/.exec(text);
  if (short) return { month: Number(short[2]) - 1, day: Number(short[1]) };
  const after = dayAfter.exec(text);
  if (after) return { month: months.get(after[1]!.toLowerCase())!, day: Number(after[2]) };
  const before = dayBefore.exec(text);
  return before && { month: months.get(before[2]!.toLowerCase())!, day: Number(before[1]) };
}

const MORNING = /^(a|上午|午前|오전|öö|sa|дп)$/i;
const CLOCKS = [
  /\b(?<hour>\d{1,2})(?:[:.](?<minute>\d{2}))?\s*(?<half>[ap])\.?\s?m\b/gi,
  /(?<half>上午|下午|午前|午後|오전|오후|ÖÖ|ÖS)\s*(?<hour>\d{1,2})(?:\s*[:時时點点시]\s*(?<minute>\d{2})?)?/gi,
  /\b(?<hour>\d{1,2}):(?<minute>\d{2})\s*(?<half>SA|CH|дп|пп)(?!\p{L})/giu,
  /\b(?<hour>\d{1,2}):(?<minute>\d{2})\b/g,
  /\b(?<hour>\d{1,2})\s?h\s?(?<minute>\d{2})\b/gi,
  /(?<![\d.,])(?<![$€£¥₹]\s?)(?<hour>(?<=(?:pukul|jam)\s+)\d|\d{2})\.(?<minute>\d{2})(?![\d.]*\d|\s?(?:[$€£¥₹%/]|USD|EUR))/gi,
  /\b(?<hour>\d{1,2})\s*(?:Uhr\b|[時时點点시](?![間间간])\s*(?:(?<minute>\d{1,2})\s*[分분])?)/gi,
];

/** The last one in the text: the time of the message itself can come before the notice. */
function clockIn(text: string): { hour: number; minute: number } | null {
  for (const clock of CLOCKS) {
    const found = [...text.matchAll(clock)].at(-1)?.groups;
    if (!found) continue;
    const hour = Number(found['hour']);
    const half = found['half'];
    return { hour: half ? (hour % 12) + (MORNING.test(half) ? 0 : 12) : hour, minute: Number(found['minute'] ?? 0) };
  }
  return null;
}

/** When the notice says that the limit ends, in the clock of this computer, or null when it does not say. */
export function limitEnds(text: string, now: Date): number | null {
  const span = spanIn(text);
  if (span !== null) return now.getTime() + span;

  const known = namesOf();
  const clock = clockIn(text);
  const end = new Date(now);
  let hasDay = true;
  const date = dateIn(text, known);
  const weekday = known.day.exec(text)?.[1];
  if (date) {
    end.setMonth(date.month, date.day);
    if (end.getTime() < now.getTime() - 24 * HOUR) end.setFullYear(end.getFullYear() + 1);
  } else if (weekday) end.setDate(end.getDate() + ((known.days.get(weekday.toLowerCase())! - end.getDay() + 7) % 7));
  else if (known.tomorrow.test(text)) end.setDate(end.getDate() + 1);
  else hasDay = false;
  if (!clock && !hasDay) return null;
  if (clock) {
    if (clock.hour > 23) return null;
    end.setHours(clock.hour, clock.minute, 0, 0);
  } else end.setHours(23, 59, 0, 0);
  // Without a day it is the next time that the clock says so; a weekday that is over is the one of next week.
  if (end <= now) end.setDate(end.getDate() + (hasDay ? 7 : 1));
  return end.getTime();
}

/** The page shows without its marks what we read with them. */
const bare = (text: string): string => text.replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Only looked for when an answer did not come: many sites show a notice and go on with a smaller model.
 * What the user or the chatbot wrote may speak of limits too, so long messages do not count.
 */
export function findLimit(doc: Document, messages: string[], now: Date): { ends: number | null } | null {
  const last = messages.at(-1) ?? '';
  const long = messages.filter((message) => message.length > MAX).map(bare);
  const notices = [...doc.body.querySelectorAll('div, p, span, section, li, h1, h2, h3, h4')]
    .filter((item) => !item.closest('nav, aside, script, style'))
    .map((item) => item.textContent.trim().replace(/\s+/g, ' '))
    .filter((text) => saysLimit(text) && !long.some((message) => message.includes(bare(text))));
  if (saysLimit(last)) notices.push(last);
  if (!notices.length) return null;
  const timed = notices.flatMap((text) => {
    const ends = limitEnds(text, now);
    return ends === null ? [] : [{ text, ends }];
  });
  // What is around a notice can have other times in it.
  const inner = timed.filter(({ text }) => !timed.some((other) => other.text !== text && text.includes(other.text)));
  return { ends: inner.length ? Math.max(...inner.map(({ ends }) => ends)) : null };
}
