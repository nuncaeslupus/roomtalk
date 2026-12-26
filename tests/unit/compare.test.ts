import { expect, test } from 'vitest';
import { play, roomOf } from './rooms.ts';

const ANSWERS = ['', 'As ChatGPT, I say pear.', 'Gemini here: apple.', 'B is best.'];
const run = (question = 'Which fruit?') =>
  play(roomOf({ tool: 'compare', evaluator: 'gemini', rounds: 1, question }), (turn) => ANSWERS[turn]!);

test('test_compare_evaluator_message_has_no_names', () => {
  const orders = new Set<string>();
  for (let index = 0; index < 60; index++) {
    const step = run().steps[2]!;
    expect(step.sent).not.toMatch(/chatgpt|gemini/i);
    expect(step.sent).toContain('I say pear.');
    // The page can still tell who wrote which answer.
    expect(step.sent.indexOf('pear') < step.sent.indexOf('apple')).toBe(step.authors![0] === 'chatgpt');
    orders.add(step.authors!.join());
  }
  expect(orders.size).toBe(2);
});

test('test_compare_question_about_a_chatbot_keeps_its_name', () => {
  expect(run('Is Gemini good?').steps[2]!.sent).toContain('Gemini here');
});

test('test_compare_without_evaluator_ends_after_the_answers', () => {
  const room = play(roomOf({ tool: 'compare', rounds: 1 }), () => 'Pear');
  expect(room.steps.map((step) => step.sent)).toEqual(['Secret question', 'Secret question']);
});
