/** The two sites as pretend pages, for tests that need the real extension but no real chatbot. */
import { writeAndSend } from '../../src/plugins/write.ts';
import type { ChatbotPlugin, PageState } from '../../src/plugins/types.ts';
import { CHATBOTS } from '../../src/shared/chatbots.ts';

export const PLUGINS: readonly ChatbotPlugin[] = CHATBOTS.map(({ id, newChatUrl }) => ({
  id,
  origin: new URL(newChatUrl).origin,
  newChatUrl,
  chatIdFrom: (url) => /\/c\/(\w+)/.exec(url)?.[1] ?? null,
  state: (doc) => (doc.body.dataset.state as PageState | undefined) ?? 'unknown',
  send: async (doc, text) => {
    const box = doc.querySelector('textarea');
    // Most sites have a box of their own, which takes only what is typed.
    if (!box) return writeAndSend(doc, '[contenteditable]', 'button', text);
    box.value = text;
    doc.querySelector('button')!.click();
  },
  read: (doc) =>
    [...doc.querySelectorAll<HTMLElement>('[data-role]')].map((item) => ({
      role: item.dataset.role as 'user' | 'assistant',
      markdown: item.textContent ?? '',
    })),
  mode: (doc) => doc.body.dataset.mode ?? null,
  stalls: id === 'gemini' || id === 'mistral',
  stop: (doc) => {
    doc.body.dataset.state = 'ready';
  },
}));
