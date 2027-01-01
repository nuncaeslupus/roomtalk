/** Mistral, whose chat was called Le Chat and is now Vibe, as seen on 2026-12-31. Every selector of the site is in this file. */
import { wordsIn } from '../mode.ts';
import { plainCode, toMarkdown } from '../markdown.ts';
import type { ChatbotPlugin, Message, PageState } from '../types.ts';
import { writeAndSend } from '../write.ts';

const COMPOSER = 'form [contenteditable="true"]';
/** The form has another one, always hidden. It goes away while an answer is being written. */
const SUBMIT = 'form button[type="submit"]:not([hidden])';
/** Its label is translated, but its icon, a square, is the same in every language. */
const STOP = 'form button[type="button"]:has(path[d="M20 4H4V20H20V4Z"]), form button[aria-label*="stop" i], form button[aria-label*="detener" i]';
/** As seen on 2027-01-02 without a session: it says how it answers, such as "Think", in the language of the page. */
const MODE = 'form button[data-menu-trigger][aria-haspopup="menu"]';
const MESSAGE = '[data-message-author-role]';
const USER_TEXT = '.rich-text-editor';
/** Without its reasoning, which is a part of another type. */
const ANSWER_TEXT = '[data-message-part-type="answer"]';
/** Without a session the site answers too, but keeps nothing. */
const LOGIN = 'a[href^="/login"]';
const HUMAN_CHECK = 'iframe[src*="challenges.cloudflare.com"]';

function state(doc: Document): PageState {
  if (doc.querySelector(HUMAN_CHECK)) return 'human-check';
  if (doc.querySelector(LOGIN)) return 'login';
  if (!doc.querySelector(COMPOSER)) return 'unknown';
  return doc.querySelector(STOP) || !doc.querySelector(SUBMIT) ? 'writing' : 'ready';
}

const readAnswer = (message: Element): string =>
  [...message.querySelectorAll(ANSWER_TEXT)]
    .map((part) =>
      toMarkdown(part, (copy) => {
        for (const box of copy.querySelectorAll('[data-testid="code-block"]')) {
          const language = box.querySelector('[data-exclude-copy] span')?.textContent.trim() ?? '';
          plainCode(box, box.querySelector('pre')?.textContent ?? '', language);
        }
        // Buttons, and the icon of the site inside a link.
        for (const extra of copy.querySelectorAll('[data-exclude-copy]')) extra.remove();
      }),
    )
    .join('\n\n');

function readQuestion(message: Element): string {
  const lines = [...message.querySelectorAll(`${USER_TEXT} p`)].map((line) => line.textContent.trim());
  return lines.length ? lines.join('\n') : (message.querySelector(USER_TEXT)?.textContent.trim() ?? '');
}

const read = (doc: Document): Message[] =>
  [...doc.querySelectorAll(MESSAGE)].map((message) =>
    message.getAttribute('data-message-author-role') === 'user'
      ? { role: 'user', markdown: readQuestion(message) }
      : { role: 'assistant', markdown: readAnswer(message) },
  );

export const mistral: ChatbotPlugin = {
  id: 'mistral',
  origin: 'https://chat.mistral.ai',
  newChatUrl: 'https://chat.mistral.ai/work',
  chatIdFrom: (url) => /\/(?:work|chat)\/([0-9a-f]{8}-[0-9a-f-]{27})/.exec(url)?.[1] ?? null,
  state,
  mode: (doc) => wordsIn(doc.querySelector(MODE)),
  send: (doc, text) => writeAndSend(doc, COMPOSER, SUBMIT, text),
  read,
  stalls: true,
  stop: (doc) => doc.querySelector<HTMLElement>(STOP)?.click(),
};
