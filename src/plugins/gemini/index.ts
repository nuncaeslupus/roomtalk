/** Gemini, as seen on 2026-12-26. Every selector of the site is in this file. */
import { sleep } from '../../shared/sleep.ts';
import { wordsIn } from '../mode.ts';
import { plainCode, plainFormula, toMarkdown } from '../markdown.ts';
import type { ChatbotPlugin, Message, PageState } from '../types.ts';
import { writeAndSend } from '../write.ts';

const COMPOSER = 'rich-textarea [contenteditable="true"]';
/** The same button sends and stops; its class says which of the two it does now. */
const SEND = '.send-button.submit button';
const STOP = '.send-button.stop button';
const MESSAGE = 'user-query, model-response';
/** Deep Research, as seen on 2026-12-31: a tool of the menu of the box, a plan to accept, and a report in a panel. */
const MENU = 'simplified-input-menu button[aria-haspopup="menu"]';
const MENU_ITEM = '.cdk-overlay-container [role^="menuitem"]';
const DEEP_IS_ON = '[data-test-id="deselect-drawer-item-gem-button"]';
/** As seen on 2027-01-02: "Neon" and "High", the model and how much it thinks. */
const MODE = '[data-test-id="bard-mode-menu-button"]';
const ACCEPT_PLAN = 'deep-research-confirmation-widget [data-test-id="confirm-button"] button';
const REPORT_CARD = 'immersive-entry-chip gem-processing-card';
const REPORT_TEXT = 'deep-research-immersive-panel message-content .markdown';
const USER_LINE = '.query-text-line';
const ANSWER_TEXT = 'message-content .markdown';

function state(doc: Document): PageState {
  if (doc.querySelector('iframe[src*="/recaptcha/"][title*="challenge"]')) return 'human-check';
  if (!doc.querySelector(COMPOSER)) return doc.querySelector('a[href*="accounts.google.com/ServiceLogin"]') ? 'login' : 'unknown';
  if (doc.querySelector(STOP) || lastAnswer(doc)?.querySelector(`${REPORT_CARD}.processing`)) return 'writing';
  // Gemini marks an answer as finished only in a tab that is seen, so its mark cannot be used:
  // the completion code, or an answer that no longer changes, says when it is over.
  return 'ready';
}

const lastAnswer = (doc: Document): Element | undefined => [...doc.querySelectorAll('model-response')].at(-1);

function readAnswer(message: Element): string {
  // The report is in a panel next to the chat, and its answer only announces it.
  const report = message.querySelector(REPORT_CARD) ? message.ownerDocument.querySelectorAll(REPORT_TEXT) : [];
  return [...(report.length ? report : message.querySelectorAll(ANSWER_TEXT))]
    .map((part) =>
      toMarkdown(part, (copy) => {
        for (const box of copy.querySelectorAll('code-block')) {
          const language = box.querySelector('.code-block-decoration > span')?.textContent?.trim() ?? '';
          plainCode(box, box.querySelector('pre code')?.textContent ?? '', language);
        }
        // A picture is inside a button, with its caption and its source around it.
        for (const box of copy.querySelectorAll('.attachment-container')) {
          const pictures = [...box.querySelectorAll('img')].filter((picture) => picture.src.startsWith('https:') && !picture.closest('weather-card'));
          box.replaceWith(...pictures.map((picture) => {
            const line = copy.ownerDocument.createElement('p');
            line.append(picture);
            return line;
          }));
        }
        for (const formula of copy.querySelectorAll('[data-math]')) plainFormula(formula, formula.getAttribute('data-math')!, formula.matches('.math-block'));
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

const isTool = (item: Element): boolean => /deep research/i.test(item.textContent);

async function turnOn(doc: Document): Promise<void> {
  if (doc.querySelector(DEEP_IS_ON)) return;
  const items = (): HTMLElement[] => [...doc.querySelectorAll<HTMLElement>(MENU_ITEM)];
  doc.querySelector<HTMLElement>(MENU)?.click();
  await sleep(1_000);
  // It can be inside of another menu, whose name depends on the language.
  for (const menu of items().filter((item) => item.getAttribute('aria-haspopup') === 'menu')) {
    if (items().some(isTool)) break;
    menu.click();
    await sleep(1_000);
  }
  const tool = items().find(isTool);
  if (tool) tool.click();
  else doc.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
  await sleep(1_000);
}

/** When each plan was accepted: its button stays there. */
const accepted = new WeakMap<Element, number>();

function advance(doc: Document): 'none' | 'working' | 'report' {
  const answer = lastAnswer(doc);
  const accept = answer?.querySelector<HTMLButtonElement>(ACCEPT_PLAN);
  if (accept && !accept.disabled && Date.now() - (accepted.get(accept) ?? 0) > 30_000) {
    accepted.set(accept, Date.now());
    accept.click();
  }
  const card = answer?.querySelector<HTMLElement>(REPORT_CARD);
  if (!card) return accept ? 'working' : 'none';
  if (card.matches('.processing')) return 'working';
  if (doc.querySelector(REPORT_TEXT)?.textContent.trim()) return 'report';
  card.click();
  return 'working';
}

export const gemini: ChatbotPlugin = {
  id: 'gemini',
  origin: 'https://gemini.google.com',
  newChatUrl: 'https://gemini.google.com/app',
  chatIdFrom: (url) => /\/app\/([0-9a-f]{12,})/.exec(url)?.[1] ?? null,
  state,
  mode: (doc) => [wordsIn(doc.querySelector(MODE)), doc.querySelector(DEEP_IS_ON) && 'Deep Research'].filter(Boolean).join(' · ') || null,
  send: (doc, text) => writeAndSend(doc, COMPOSER, SEND, text),
  read,
  activity: (doc) => lastAnswer(doc)?.querySelector(`${REPORT_CARD}.processing .current-step`)?.textContent.trim() || null,
  stalls: true,
  deep: { turnOn, advance },
  stop: (doc) => doc.querySelector<HTMLElement>(STOP)?.click(),
};
