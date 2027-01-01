/**
 * DeepSeek, as seen on 2026-12-31. Every selector of the site is in this file.
 * Most of its class names change with each version of the site; only those that begin with `ds-` or `md-` stay.
 */
import { switchesIn } from '../mode.ts';
import { plainCode, toMarkdown } from '../markdown.ts';
import type { ChatbotPlugin, Message, PageState } from '../types.ts';
import { writeAndSend } from '../write.ts';

const COMPOSER = 'textarea';
/** The same button sends and stops. */
const ACTION = '.ds-button--primary.ds-button--circle';
const SEND = `${ACTION}:not(.ds-button--disabled)`;
/** As seen on 2027-01-02: DeepThink and Search. The site does not name its model. */
const MODE = '.ds-toggle-button[aria-pressed]';
const ROW = '[data-virtual-list-item-key]';
const USER_TEXT = '.ds-collapsible-text';
/** Without its reasoning and its search steps, which are in `.ds-think-content`. */
const ANSWER_TEXT = '.ds-assistant-message-main-content';
const HUMAN_CHECK = 'iframe[src*="challenges.cloudflare.com"]';

/** The buttons under a message join its row when it is complete. */
const isWriting = (doc: Document): boolean => {
  const last = [...doc.querySelectorAll(ROW)].at(-1);
  return last !== undefined && !last.querySelector(USER_TEXT) && last.matches(':has(> .ds-message:last-child)');
};

function state(doc: Document): PageState {
  if (doc.querySelector(HUMAN_CHECK)) return 'human-check';
  // The login page has not been seen.
  if (doc.location.pathname.startsWith('/sign_in') || doc.querySelector('input[type="password"]')) return 'login';
  if (!doc.querySelector(COMPOSER) || !doc.querySelector(ACTION)) return 'unknown';
  return isWriting(doc) ? 'writing' : 'ready';
}

const readAnswer = (row: Element): string =>
  [...row.querySelectorAll(ANSWER_TEXT)]
    .map((part) =>
      toMarkdown(part, (copy) => {
        for (const box of copy.querySelectorAll('.md-code-block')) {
          const banner = box.querySelector('.md-code-block-banner-wrap');
          for (const button of banner?.querySelectorAll('[role="button"]') ?? []) button.remove();
          plainCode(box, box.querySelector('pre')?.textContent ?? '', banner?.textContent.trim() ?? '');
        }
        for (const mark of copy.querySelectorAll('.ds-markdown-cite')) (mark.closest('a') ?? mark).remove();
      }),
    )
    .join('\n\n');

const read = (doc: Document): Message[] =>
  [...doc.querySelectorAll(ROW)].map((row) => {
    const question = row.querySelector(USER_TEXT);
    return question ? { role: 'user', markdown: question.textContent.trim() } : { role: 'assistant', markdown: readAnswer(row) };
  });

export const deepseek: ChatbotPlugin = {
  id: 'deepseek',
  origin: 'https://chat.deepseek.com',
  newChatUrl: 'https://chat.deepseek.com/',
  chatIdFrom: (url) => /\/chat\/s\/([0-9a-f]{8}-[0-9a-f-]{27})/.exec(url)?.[1] ?? null,
  state,
  mode: (doc) => switchesIn(doc.querySelectorAll(MODE)),
  send: (doc, text) => writeAndSend(doc, COMPOSER, SEND, text),
  read,
  stop: (doc) => {
    if (isWriting(doc)) doc.querySelector<HTMLElement>(ACTION)?.click();
  },
};
