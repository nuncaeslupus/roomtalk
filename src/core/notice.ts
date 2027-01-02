import { saysLimit } from './limit.ts';

/** Learns what a site says when it does not answer: the short texts that were not in the page before our message. */

const TEXTS = 'div, p, span, section, li, h1, h2, h3, h4';
/** Menus and lists of chats have words of the user, and the box has our message. */
const NOT_NOTICES = 'nav, aside, [role="navigation"], [role="complementary"], side-navigation-v2, details, [class*="think" i], [class*="reasoning" i], header, button, a, textarea, script, style, noscript, [contenteditable="true"]';
/** These are notices also when we don't know what was there before. */
const SURE = '[role="alert"], [role="alertdialog"], [aria-live="assertive"]';
const LEAST = 12;
const MOST = 400;
const MOST_ALL = 800;
const MOSTLY = 0.7;

const plain = (text: string): string => text.trim().replace(/\s+/g, ' ');

/** Only the elements with words of their own, so that a text is not found again in everything around it. */
function textsOf(doc: Document): { item: Element; text: string }[] {
  return [...doc.body.querySelectorAll(TEXTS)]
    .filter((item) => !item.closest(NOT_NOTICES) && [...item.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim()))
    .map((item) => ({ item, text: plain(item.textContent) }))
    .filter(({ text }) => text.length >= LEAST && text.length <= MOST);
}

export const wordsOfPage = (doc: Document): Set<string> => new Set(textsOf(doc).map(({ text }) => text));

/** Without `before`, only what the page itself marks as a notice. What was said in the chat is never one. */
export function readNotice(doc: Document, before: Set<string> | null, messages: string[]): string | null {
  // The addresses of links are not in the page. The name of the chat can be anywhere in it.
  const said = [...messages.map((text) => text.replace(/\]\([^)\s]*\)/g, ']')), doc.title].map(lettersOf).join(' ');
  const words = new Set(messages.flatMap(wordsOf));
  /** A formula or a footnote is not drawn as it is written, so a text made of the words of the chat is from the chat. */
  const isOfChat = (text: string): boolean => {
    const own = wordsOf(text);
    return own.length > 0 && own.filter((word) => words.has(word)).length >= own.length * MOSTLY;
  };
  const found: { text: string; rank: number }[] = [];
  for (const { item, text } of textsOf(doc)) {
    if (before ? before.has(text) : !item.closest(SURE)) continue;
    if (said.includes(lettersOf(text)) || found.some((other) => other.text.includes(text))) continue;
    if (!saysLimit(text) && isOfChat(text)) continue;
    found.push({ text, rank: saysLimit(text) ? 0 : item.closest(SURE) ? 1 : 2 });
  }
  // There is no place for all: the most likely ones go first.
  return found.toSorted((a, b) => a.rank - b.rank).map(({ text }) => text).join('\n').slice(0, MOST_ALL) || null;
}

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];

/** The page draws the marks of Markdown, so only letters and numbers can be compared. */
function lettersOf(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}
