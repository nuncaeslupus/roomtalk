/** Learns what a site says when it does not answer: the short texts that were not in the page before our message. */

const TEXTS = 'div, p, span, section, li, h1, h2, h3, h4';
/** Menus and lists of chats have words of the user, and the box has our message. */
const NOT_NOTICES = 'nav, aside, header, button, a, textarea, script, style, noscript, [contenteditable="true"]';
/** These are notices also when we don't know what was there before. */
const SURE = '[role="alert"], [role="alertdialog"], [aria-live="assertive"]';
const LEAST = 12;
const MOST = 400;
const MOST_ALL = 800;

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
  const said = messages.map(lettersOf).join(' ');
  const found: string[] = [];
  for (const { item, text } of textsOf(doc)) {
    if (before ? before.has(text) : !item.closest(SURE)) continue;
    if (said.includes(lettersOf(text)) || found.some((other) => other.includes(text))) continue;
    found.push(text);
  }
  return found.join('\n').slice(0, MOST_ALL) || null;
}

/** The page draws the marks of Markdown, so only letters and numbers can be compared. */
function lettersOf(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}
