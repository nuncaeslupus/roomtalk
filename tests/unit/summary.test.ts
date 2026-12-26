import { expect, test } from 'vitest';
import { roomToMarkdown } from '../../src/core/export.ts';
import { summarize } from '../../src/core/summary.ts';
import { play, roomOf } from './rooms.ts';

const secret = (turn: number): string => `Secret ${turn}`;

test('test_summary_counts_only_finished_rooms_and_has_no_text', () => {
  const rooms = [play(roomOf(), secret), { ...play(roomOf(), secret, undefined, 2), status: 'paused' as const }];
  const summary = summarize(rooms);
  expect(summary).toMatchObject({ completed_rooms: 1, duplicate_messages: 0 });
  expect(JSON.stringify(summary)).not.toContain('Secret');
});

test('test_summary_counts_repeated_messages', () => {
  const room = play(roomOf(), secret);
  room.steps[2]!.copies = 2;
  expect(summarize([room])).toMatchObject({ duplicate_messages: 1 });
});

test('test_markdown_file_has_question_and_answers_without_codes', () => {
  expect(roomToMarkdown(play(roomOf(), secret, undefined, 2))).toBe(
    '# Secret question\n\n## 1. ChatGPT\n\nSecret 1\n\n## 2. Gemini\n\nSecret 2\n',
  );
});
