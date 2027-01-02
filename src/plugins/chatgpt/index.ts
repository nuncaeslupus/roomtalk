/** ChatGPT, as seen on 2026-12-26. Every selector of the site is in this file. */
import { switchesIn, wordsIn } from '../mode.ts';
import { plainCode, toMarkdown } from '../markdown.ts';
import type { ChatbotPlugin, Message, PageState } from '../types.ts';
import { writeAndSend } from '../write.ts';

const COMPOSER = '[data-composer-markdown][contenteditable="true"], #prompt-textarea[contenteditable="true"]';
/** One button with three uses: start voice, send, and stop while an answer is being written. */
const ACTION = 'button[data-composer-primary-action]';
const SEND = `${ACTION}[type="submit"]`;
/** As seen on 2027-01-02 in a free account: a switch, "Think". Paid accounts have a menu there, not seen yet. */
const MODE = '[data-composer-model-picker]';
const MESSAGE = '[data-content-search-unit-key$=":user"], [data-content-search-unit-key$=":assistant"]';
const USER_TEXT = '[data-user-message-bubble] .whitespace-pre-wrap';
const ANSWER_TEXT = '[data-markdown-text-style="assistant-message"]';
const HUMAN_CHECK = 'iframe[src*="challenges.cloudflare.com"]';
/** Long code is drawn only in part; what is missing shows as a gap. */
const HIDDEN_CODE = `${ANSWER_TEXT} .cm-gap`;

function isWriting(doc: Document): boolean {
  const action = doc.querySelector<HTMLButtonElement>(ACTION);
  // Right after an answer the button is disabled for a moment, before the last text appears.
  return action !== null && (action.disabled || (action.type !== 'submit' && !action.hasAttribute('data-composer-voice-start')));
}

function state(doc: Document): PageState {
  if (doc.querySelector(HUMAN_CHECK)) return 'human-check';
  if (doc.querySelector('[data-testid="login-button"]')) return 'login';
  if (!doc.querySelector(COMPOSER) || !doc.querySelector(ACTION)) return 'unknown';
  if (isWriting(doc)) return 'writing';
  return doc.querySelector(HIDDEN_CODE) ? 'unknown' : 'ready';
}

function readAnswer(message: Element): string {
  const parts = [...message.querySelectorAll(ANSWER_TEXT)];
  return parts
    .map((part) =>
      toMarkdown(part, (copy) => {
        for (const box of copy.querySelectorAll('[data-code-block]')) {
          const lines = [...box.querySelectorAll('.cm-line')].map((line) => line.textContent);
          plainCode(box, lines.join('\n'), box.getAttribute('data-language') ?? '');
        }
        // The small buttons that name a source, not links that belong to the text.
        for (const source of copy.querySelectorAll('[data-d-component="popover-trigger"][role="button"]')) source.remove();
      }),
    )
    .join('\n\n');
}

function read(doc: Document): Message[] {
  return [...doc.querySelectorAll(MESSAGE)].map((message) =>
    message.getAttribute('data-content-search-unit-key')!.endsWith(':user')
      ? { role: 'user', markdown: message.querySelector(USER_TEXT)?.textContent ?? '' }
      : { role: 'assistant', markdown: readAnswer(message) },
  );
}

export const chatgpt: ChatbotPlugin = {
  id: 'chatgpt',
  origin: 'https://chatgpt.com',
  newChatUrl: 'https://chatgpt.com/',
  // A new chat has a temporary `local-…` address for a moment: that is not its ID.
  chatIdFrom: (url) => /\/c\/([0-9a-f]{8}-[0-9a-f-]{27})/.exec(url)?.[1] ?? null,
  state,
  mode: (doc) => switchesIn(doc.querySelectorAll(`${MODE} [aria-pressed]`)) ?? wordsIn(doc.querySelector(MODE)),
  send: (doc, text) => writeAndSend(doc, COMPOSER, SEND, text),
  read,
  stop: (doc) => {
    if (isWriting(doc)) doc.querySelector<HTMLElement>(ACTION)?.click();
  },
};
