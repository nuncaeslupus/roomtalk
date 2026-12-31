/** Gemini, as seen on 2026-12-26. Every selector of the site is in this file. */
import { plainCode, toMarkdown } from '../markdown.ts';
import type { ChatbotPlugin, Message, PageState } from '../types.ts';
import { writeAndSend } from '../write.ts';

const COMPOSER = 'rich-textarea [contenteditable="true"]';
/** The same button sends and stops; its class says which of the two it does now. */
const SEND = '.send-button.submit button';
const STOP = '.send-button.stop button';
const MESSAGE = 'user-query, model-response';
const USER_LINE = '.query-text-line';
const ANSWER_TEXT = 'message-content .markdown';

function state(doc: Document): PageState {
  if (doc.querySelector('iframe[src*="/recaptcha/"][title*="challenge"]')) return 'human-check';
  if (!doc.querySelector(COMPOSER)) return doc.querySelector('a[href*="accounts.google.com/ServiceLogin"]') ? 'login' : 'unknown';
  if (doc.querySelector(STOP)) return 'writing';
  // Gemini marks an answer as finished only in a tab that is seen, so its mark cannot be used:
  // the completion code, or an answer that no longer changes, says when it is over.
  return 'ready';
}

function readAnswer(message: Element): string {
  return [...message.querySelectorAll(ANSWER_TEXT)]
    .map((part) =>
      toMarkdown(part, (copy) => {
        for (const box of copy.querySelectorAll('code-block')) {
          const language = box.querySelector('.code-block-decoration > span')?.textContent?.trim() ?? '';
          plainCode(box, box.querySelector('pre code')?.textContent ?? '', language);
        }
        // A picture is inside a button, with its caption and its source around it.
        for (const box of copy.querySelectorAll('.attachment-container')) {
          const pictures = [...box.querySelectorAll('img')].filter((picture) => picture.src.startsWith('https:'));
          box.replaceWith(...pictures.map((picture) => {
            const line = copy.ownerDocument.createElement('p');
            line.append(picture);
            return line;
          }));
        }
        for (const formula of copy.querySelectorAll('[data-math]')) formula.replaceWith(`$${formula.getAttribute('data-math')}$`);
        for (const extra of copy.querySelectorAll('.table-footer, source-footnote, sources-carousel-inline')) extra.remove();
      }),
    )
    .join('\n\n');
}

function read(doc: Document): Message[] {
  return [...doc.querySelectorAll(MESSAGE)].map((message) =>
    message.localName === 'user-query'
      ? { role: 'user', markdown: [...message.querySelectorAll(USER_LINE)].map((line) => line.textContent?.trim()).join('\n') }
      : { role: 'assistant', markdown: readAnswer(message) },
  );
}

export const gemini: ChatbotPlugin = {
  id: 'gemini',
  origin: 'https://gemini.google.com',
  newChatUrl: 'https://gemini.google.com/app',
  chatIdFrom: (url) => /\/app\/([0-9a-f]{12,})/.exec(url)?.[1] ?? null,
  state,
  send: (doc, text) => writeAndSend(doc, COMPOSER, SEND, text),
  read,
  stop: (doc) => doc.querySelector<HTMLElement>(STOP)?.click(),
};
