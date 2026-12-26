import { expect, test } from 'vitest';
import { resultOf, summarize } from '../../src/core/batch.ts';
import { roomToMarkdown } from '../../src/core/export.ts';
import { addStep, createRoom, type Room } from '../../src/core/room.ts';

const request = { question: 'Secret question', language: 'en' as const, chatbots: ['chatgpt' as const, 'gemini' as const] };

function roomWith(answers: number): Room {
  let room = createRoom(request);
  for (let turn = 1; turn <= answers; turn++) {
    const step = { ...room.steps.at(-1)!, phase: 'answered' as const, answer: `Secret ${turn}`, code: 'done' as const, endedAt: new Date().toISOString() };
    room = addStep({ ...room, steps: room.steps.with(-1, step) });
  }
  return room;
}

test('test_summary_counts_paused_rooms_as_not_completed', () => {
  const results = [roomWith(4), { ...roomWith(2), status: 'paused' as const }, { ...roomWith(3), status: 'stopped' as const }].map(resultOf);
  const summary = summarize({ request, area: { left: 0, top: 0, width: 1, height: 1 }, total: 20, results });
  expect(summary).toMatchObject({ total: 20, completed_rooms: 1 });
  expect(JSON.stringify(summary)).not.toContain('Secret');
});

test('test_room_sends_four_messages_and_ends', () => {
  const room = roomWith(4);
  expect(room.status).toBe('done');
  expect(room.steps.map((step) => step.chatbot)).toEqual(['chatgpt', 'gemini', 'chatgpt', 'gemini']);
});

test('test_markdown_file_has_question_and_answers_without_codes', () => {
  const text = roomToMarkdown(roomWith(2));
  expect(text).toBe('# Secret question\n\n## 1. ChatGPT\n\nSecret 1\n\n## 2. Gemini\n\nSecret 2\n');
});
