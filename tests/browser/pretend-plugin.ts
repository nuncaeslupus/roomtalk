/** The two sites as pretend pages, for tests that need the real extension but no real chatbot. */
import type { ChatbotPlugin, PageState } from '../../src/plugins/types.ts';
import { CHATBOTS } from '../../src/shared/chatbots.ts';

export const PLUGINS: readonly ChatbotPlugin[] = CHATBOTS.map(({ id, newChatUrl }) => ({
  id,
  origin: new URL(newChatUrl).origin,
  newChatUrl,
  chatIdFrom: (url) => /\/c\/(\w+)/.exec(url)?.[1] ?? null,
  state: (doc) => (doc.body.dataset.state as PageState | undefined) ?? 'unknown',
  send: async (doc, text) => {
    doc.querySelector('textarea')!.value = text;
    doc.querySelector('button')!.click();
  },
  read: (doc) =>
    [...doc.querySelectorAll<HTMLElement>('[data-role]')].map((item) => ({
      role: item.dataset.role as 'user' | 'assistant',
      markdown: item.textContent ?? '',
    })),
  stalls: id === 'gemini',
  stop: (doc) => {
    doc.body.dataset.state = 'ready';
  },
}));
