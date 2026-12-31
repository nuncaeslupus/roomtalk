/**
 * Claude. How its messages look comes from AI Chat Exporter (MIT, same owner), as seen until 2026-12-18.
 * The box, the buttons and the login page have not been seen yet: the page check records them.
 */
import { toMarkdown } from '../markdown.ts';
import type { ChatbotPlugin, Message, PageState } from '../types.ts';
import { writeAndSend } from '../write.ts';

const COMPOSER = '[data-testid="chat-input"][contenteditable="true"], .ProseMirror[contenteditable="true"]';
const SEND = 'button[data-testid="send-button"], button[aria-label*="send message" i], button[aria-label*="enviar mensaje" i]';
const STOP = 'button[data-testid="stop-button"], button[aria-label*="stop response" i], button[aria-label*="detener respuesta" i]';
const USER = '[data-testid="user-message"]';
const ANSWER = '[data-is-streaming]';
const ANSWER_TEXT = '.standard-markdown, .progressive-markdown';
/** The second is the whole page that asks whether you are a person, as seen on 2026-12-31. */
const HUMAN_CHECK = 'iframe[src*="challenges.cloudflare.com"], .main-wrapper[role="main"] > .main-content';

function state(doc: Document): PageState {
  if (doc.querySelector(HUMAN_CHECK)) return 'human-check';
  if (doc.location.pathname.startsWith('/login')) return 'login';
  if (!doc.querySelector(COMPOSER)) return 'unknown';
  return doc.querySelector(`[data-is-streaming="true"], ${STOP}`) ? 'writing' : 'ready';
}

function readAnswer(message: Element): string {
  return [...message.querySelectorAll(ANSWER_TEXT)]
    .filter((part) => !part.parentElement!.closest(ANSWER_TEXT))
    .map((part) => toMarkdown(part, () => {}))
    .join('\n\n');
}

function readQuestion(message: Element): string {
  const lines = [...message.querySelectorAll('p')].map((line) => line.textContent.trim());
  return lines.length ? lines.join('\n') : message.textContent.trim();
}

const read = (doc: Document): Message[] =>
  [...doc.querySelectorAll(`${USER}, ${ANSWER}`)].map((message) =>
    message.matches(USER) ? { role: 'user', markdown: readQuestion(message) } : { role: 'assistant', markdown: readAnswer(message) },
  );

export const claude: ChatbotPlugin = {
  id: 'claude',
  origin: 'https://claude.ai',
  newChatUrl: 'https://claude.ai/new',
  chatIdFrom: (url) => /\/chat\/([0-9a-f]{8}-[0-9a-f-]{27})/.exec(url)?.[1] ?? null,
  state,
  send: (doc, text) => writeAndSend(doc, COMPOSER, SEND, text),
  read,
  stop: (doc) => doc.querySelector<HTMLElement>(STOP)?.click(),
};
