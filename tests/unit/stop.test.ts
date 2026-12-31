import { expect, test } from 'vitest';
import { isOverTime } from '../../src/core/stop.ts';
import { play, roomOf } from './rooms.ts';

test('test_judgement_never_extends_limits', () => {
  for (const rounds of [1, 2, 5]) {
    const room = play(roomOf({ rounds }), () => 'More!', () => 'more');
    expect([room.status, room.steps.length]).toEqual(['done', rounds * 2]);
  }
});

test('test_room_ends_early_when_everyone_is_done_after_the_first_round', () => {
  expect(play(roomOf({ rounds: 9 }), () => 'Pear').steps).toHaveLength(4);
  expect(play(roomOf({ rounds: 9 }), () => 'Pear', () => 'repeating').steps).toHaveLength(4);
  // One chatbot still has something to say in the second and third rounds.
  expect(play(roomOf({ rounds: 9 }), () => 'Pear', (turn) => (turn === 3 || turn === 6 ? 'more' : 'done')).steps).toHaveLength(8);
});

test('test_time_counts_only_while_the_room_runs', () => {
  const room = { ...roomOf(), usedMs: 29 * 60_000, runningSince: 0 };
  expect(isOverTime(room, 59_000)).toBe(false);
  expect(isOverTime(room, 60_000)).toBe(true);
  expect(isOverTime({ ...room, runningSince: null }, 9_999_999)).toBe(false);
});

test('test_conclusion_closes_the_discussion_with_the_last_answer_of_each_one', () => {
  const room = play(roomOf({ rounds: 2, evaluator: 'chatgpt' }), (turn) => `Gemini agrees, ${turn}.`, () => 'more');
  expect(room.steps.map((step) => [step.chat, step.round])).toEqual([['chatgpt', 1], ['gemini', 1], ['chatgpt', 2], ['gemini', 2], ['evaluator', 3]]);
  const { sent, authors } = room.steps[4]!;
  expect(sent).toContain('agrees, 3.');
  expect(sent).toContain('agrees, 4.');
  expect(sent).not.toMatch(/agrees, [12]|chatgpt|gemini/i);
  expect(authors!.toSorted()).toEqual(['chatgpt', 'gemini']);
});
