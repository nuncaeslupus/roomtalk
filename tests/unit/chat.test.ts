import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ChatPage } from '../../src/core/chat.ts';
import { heldBy, heldChatbots } from '../../src/core/held.ts';
import { PLUGINS } from '../../src/plugins/index.ts';
import type { ChatEvent, ChatOrder } from '../../src/shared/messages.ts';
import type { ChatbotPlugin } from '../../src/plugins/types.ts';
import { roomOf } from './rooms.ts';

const TEXT = 'RT-abcd-1-done';
const ORDER: ChatOrder = {
  chat: 'deliver', room: 'abcd', turn: 1, text: TEXT, hasHistory: true, startedChat: 'old', askCode: null, askAnswer: null, minutes: 10, acceptAsIs: false,
};

/** Delivers in a page that is ready and never changes, and returns what it told the background. */
async function deliver(address: string, messages: string[], more: { answers?: string[]; order?: object } = {}): Promise<{ events: ChatEvent[]; sent: string[] }> {
  const { document, Element, Node } = new JSDOM('<main></main>', { url: `https://chat.example/${address}` }).window;
  vi.stubGlobal('Element', Element);
  vi.stubGlobal('Node', Node);
  const events: ChatEvent[] = [];
  const sent: string[] = [];
  const plugin: ChatbotPlugin = {
    id: 'gemini', origin: '', newChatUrl: '', state: () => 'ready', stop: () => {},
    chatIdFrom: (url) => /\/c\/(\w+)/.exec(url)?.[1] ?? null,
    read: () => [...(more.answers ?? []).map((markdown) => ({ role: 'assistant' as const, markdown })), ...[...messages, ...sent].map((markdown) => ({ role: 'user' as const, markdown }))],
    send: async (_, text) => void sent.push(text),
  };
  new ChatPage(document, plugin, async (event) => {
    events.push(event);
    return true;
  }).handle({ ...ORDER, ...more.order } as ChatOrder);
  await vi.advanceTimersByTimeAsync(100_000);
  return { events, sent };
}

const outcomes = (events: ChatEvent[]): string[] => events.flatMap((event) => (event.event === 'settled' ? [event.result.outcome] : []));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test('test_chat_that_the_site_lost_gets_the_message_again', async () => {
  const { events, sent } = await deliver('', []);
  expect(sent).toEqual([TEXT]);
  expect(events.find(({ event }) => event !== 'alive')!.event).toBe('sending');
});

test('test_chat_that_stays_empty_asks_the_user_and_sends_nothing', async () => {
  const { events, sent } = await deliver('c/old', []);
  expect(sent).toEqual([]);
  expect(outcomes(events)).toEqual(['unsure']);
});

test('test_chat_long_answer_that_hides_its_question_is_read_and_nothing_is_sent_again', async () => {
  const answers = ['An older answer', `The answer\n${TEXT}`];
  // First of its chat, known to be sent, and only its code tells it.
  for (const order of [{}, { startedChat: null, wasSent: true }, { startedChat: null }]) {
    const { events, sent } = await deliver('c/old', [], { answers, order });
    expect(sent).toEqual([]);
    expect(events.at(-1)).toMatchObject({ event: 'settled', result: { outcome: 'answered', text: 'The answer' } });
  }
});

test('test_chat_without_an_answer_asks_the_user', async () => {
  const { events, sent } = await deliver('c/old', [TEXT]);
  expect(sent).toEqual([]);
  expect(outcomes(events)).toEqual(['no-answer']);
});

test('test_chat_report_of_a_research_mode_needs_no_code', async () => {
  vi.stubGlobal('Element', new JSDOM().window.Element);
  const { document } = new JSDOM('<main></main>', { url: 'https://chat.example/c/old' }).window;
  const events: ChatEvent[] = [];
  let looks = 0;
  const plugin: ChatbotPlugin = {
    id: 'gemini', origin: '', newChatUrl: '', state: () => 'ready', stop: () => {}, chatIdFrom: () => 'old', send: async () => {},
    read: () => [{ role: 'user', markdown: TEXT }, { role: 'assistant', markdown: looks > 30 ? 'The report' : 'A plan' }],
    deep: { turnOn: async () => {}, advance: () => (++looks > 30 ? 'report' : 'working') },
  };
  new ChatPage(document, plugin, async (event) => events.push(event)).handle({ ...ORDER, deep: true });
  await vi.advanceTimersByTimeAsync(40_000);
  expect(events.at(-1)).toMatchObject({ event: 'settled', result: { outcome: 'answered', code: 'done', text: 'The report' } });
});

test('test_chat_page_that_stops_while_it_writes_is_loaded_again', async () => {
  // Mistral on 2027-01-01: the answer was complete in its chat, and the page in a hidden tab waited for it for ever.
  const stuckAt = async (id: 'mistral' | 'gemini', answer: string, more: object = {}): Promise<string[]> => {
    const { document } = new JSDOM('<main></main>', { url: 'https://chat.example/c/old' }).window;
    const events: ChatEvent[] = [];
    const plugin: ChatbotPlugin = {
      id, origin: '', newChatUrl: '', stalls: PLUGINS.find((item) => item.id === id)!.stalls, state: () => 'writing', stop: () => {}, chatIdFrom: () => 'old', send: async () => {},
      read: () => [{ role: 'user', markdown: TEXT }, { role: 'assistant', markdown: answer }],
    };
    new ChatPage(document, plugin, async (event) => events.push(event)).handle({ ...ORDER, ...more });
    await vi.advanceTimersByTimeAsync(130_000);
    return outcomes(events);
  };
  expect(await stuckAt('mistral', 'Half an answ')).toEqual(['unknown']);
  expect(await stuckAt('mistral', '')).toEqual(['unknown']);
  expect(await stuckAt('gemini', 'Half an answ')).toEqual(['unknown']);
  // It may only be thinking for long: without a word, once is enough.
  expect(await stuckAt('mistral', '', { wasStuck: true })).toEqual([]);
  // Gemini forgets a chat that is closed before its first answer.
  expect(await stuckAt('gemini', '')).toEqual([]);
});

test('test_waiting_room_says_which_chatbot_keeps_it', () => {
  const waiting = roomOf();
  expect(heldBy(waiting, heldChatbots([waiting], []))).toBeUndefined();
  expect(heldBy(waiting, heldChatbots([waiting], ['gemini']))).toBe('gemini');
});

test('test_chat_says_the_mode_of_the_moment_of_sending_and_the_new_words_of_the_page', async () => {
  const { window } = new JSDOM('<main><p>An old notice of the site</p><aside><p>A chat about my secrets</p></aside></main>', { url: 'https://chat.example/c/old' });
  const { document } = window;
  vi.stubGlobal('Element', window.Element);
  vi.stubGlobal('Node', window.Node);
  const events: ChatEvent[] = [];
  const sent: string[] = [];
  let mode = '  Neon\n High ';
  const plugin: ChatbotPlugin = {
    id: 'gemini', origin: '', newChatUrl: '', state: () => 'ready', stop: () => {}, chatIdFrom: () => 'old', mode: () => mode,
    read: () => ['Hello', ...sent].map((markdown) => ({ role: 'user' as const, markdown })),
    send: async (_, text) => {
      sent.push(text);
      mode = 'Basic';
      document.querySelector('main')!.insertAdjacentHTML('beforeend', `<p>${text}</p><p>**${text}**</p><div><div>The moon is too full today</div><button>Upgrade to another plan</button></div>`);
      document.querySelector('aside')!.insertAdjacentHTML('beforeend', '<p>Another chat of mine</p>');
    },
  };
  new ChatPage(document, plugin, async (event) => {
    events.push(event);
    return true;
  }).handle({ ...ORDER, text: `${TEXT} and more`, startedChat: null } as ChatOrder);
  await vi.advanceTimersByTimeAsync(100_000);
  expect(events.find(({ event }) => event === 'sent')).toMatchObject({ mode: 'Neon High' });
  expect(events.at(-1)).toMatchObject({ event: 'settled', result: { outcome: 'no-answer', notice: 'The moon is too full today' } });
});
