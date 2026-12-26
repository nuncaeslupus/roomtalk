import { expect, test, vi } from 'vitest';
import { loadRooms, moveOldRoom } from '../../src/core/store.ts';

const step = (turn: number, chatbot: string) => ({
  turn, chatbot, chatId: `chat-${chatbot}`, phase: 'answered', codeAskedAgain: false, sent: 'Q', answer: `Pear ${turn}`, code: 'done',
  startedAt: '2026-12-26T00:50:12.356Z', endedAt: '2026-12-26T00:50:29.439Z',
});

test('test_store_old_single_room_is_kept', async () => {
  let data: Record<string, unknown> = {
    batch: {},
    room: {
      version: 1, id: '5pn5', language: 'es', question: '¿Qué fruta?', chatbots: ['chatgpt', 'gemini'], status: 'done', pauseReason: null,
      pauses: ['no-code'], limits: { messages: 4, minutes: 30 }, tabs: { chatgpt: 7 },
      steps: [step(1, 'chatgpt'), step(2, 'gemini'), step(3, 'chatgpt'), step(4, 'gemini')],
    },
  };
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: async (key: string | null) => (key === null ? data : key in data ? { [key]: data[key] } : {}),
        set: async (items: object) => void (data = { ...data, ...items }),
        remove: async (keys: string | string[]) => void (data = Object.fromEntries(Object.entries(data).filter(([key]) => ![keys].flat().includes(key)))),
      },
    },
  });
  await moveOldRoom();
  await moveOldRoom();
  expect(Object.keys(data)).toEqual(['room:5pn5']);
  const [room] = await loadRooms();
  expect(room).toMatchObject({ version: 2, tool: 'conversation', status: 'done', pauses: ['no-code'], tabs: {} });
  expect(room!.steps.map((item) => [item.round, item.chat, item.answer])).toEqual([
    [1, 'chatgpt', 'Pear 1'], [1, 'gemini', 'Pear 2'], [2, 'chatgpt', 'Pear 3'], [2, 'gemini', 'Pear 4'],
  ]);
});
