/** Grok, as seen on 2026-12-31. Every selector of the site is in this file: its class names change, its `data-` names stay. */
import { wordsIn } from '../mode.ts';
import { plainCode, toMarkdown } from '../markdown.ts';
import type { ChatbotPlugin, Message, PageState } from '../types.ts';
import { writeAndSend } from '../write.ts';

const COMPOSER = '[data-query-bar-editor]';
/** Sends, or starts the voice mode when the box is empty. While an answer is being written, the stop button takes its place. */
const ACTION = '[data-composer-action]';
const SEND = '[data-composer-action="send"]';
const STOP = '[data-testid="composer-stop"]';
/** As seen on 2027-01-02: the other menu of the box is the one of the files. */
const MODE = '[data-composer] button[aria-haspopup="menu"]:not([data-testid])';
const USER = '[data-testid="user-message"]';
const USER_TEXT = '[data-bubble-text]';
const ANSWER = '[data-testid="assistant-message"]';
/** Without its reasoning, which is in another place of the message. */
const ANSWER_TEXT = '[data-response-markdown]';
/** Not seen yet. */
const LOGIN = 'a[href*="/sign-in"]';
const HUMAN_CHECK = 'iframe[src*="challenges.cloudflare.com"]';

function state(doc: Document): PageState {
  if (doc.querySelector(HUMAN_CHECK)) return 'human-check';
  if (doc.querySelector(LOGIN)) return 'login';
  if (!doc.querySelector(COMPOSER)) return 'unknown';
  if (doc.querySelector(STOP)) return 'writing';
  return doc.querySelector(ACTION) ? 'ready' : 'unknown';
}

const readAnswer = (message: Element): string =>
  [...message.querySelectorAll(ANSWER_TEXT)]
    .map((part) =>
      toMarkdown(part, (copy) => {
        for (const box of copy.querySelectorAll('[data-markdown-code]')) {
          const source = box.querySelector('pre');
          if (source) plainCode(box, source.textContent, box.querySelector('bdi')?.textContent.trim() ?? '');
        }
        // Buttons, and the icon of the site inside a link.
        for (const extra of copy.querySelectorAll('[data-pdf-exclude], a img[alt=""]')) extra.remove();
      }),
    )
    .filter(Boolean)
    .join('\n\n');

const read = (doc: Document): Message[] =>
  [...doc.querySelectorAll(`${USER}, ${ANSWER}`)].map((message) =>
    message.matches(USER)
      ? { role: 'user', markdown: message.querySelector(USER_TEXT)?.textContent.trim() ?? '' }
      : { role: 'assistant', markdown: readAnswer(message) },
  );

export const grok: ChatbotPlugin = {
  id: 'grok',
  origin: 'https://grok.com',
  newChatUrl: 'https://grok.com/',
  chatIdFrom: (url) => /\/c\/([0-9a-f]{8}-[0-9a-f-]{27})/.exec(url)?.[1] ?? null,
  state,
  mode: (doc) => wordsIn(doc.querySelector(MODE)),
  send: (doc, text) => writeAndSend(doc, COMPOSER, SEND, text),
  read,
  stop: (doc) => doc.querySelector<HTMLElement>(STOP)?.click(),
};
