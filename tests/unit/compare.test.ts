import { expect, test } from 'vitest';
import { letterOf, orderedSteps, roomToMarkdown } from '../../src/core/export.ts';
import { play, roomOf } from './rooms.ts';

const ANSWERS = ['', 'As ChatGPT, I say pear.', 'Gemini here: apple.', 'B is best.'];
const run = (question = 'Which fruit?') =>
  play(roomOf({ tool: 'compare', evaluator: 'gemini', rounds: 1, question }), (turn) => ANSWERS[turn]!);

test('test_compare_evaluator_message_has_no_names', () => {
  const orders = new Set<string>();
  for (let index = 0; index < 60; index++) {
    const { steps } = run();
    const step = steps[2]!;
    expect(step.sent).not.toMatch(/chatgpt|gemini/i);
    expect(step.sent).toContain('I say pear.');
    // The page can still tell who wrote which answer.
    expect(step.sent.indexOf('pear')).toBeLessThan(step.sent.indexOf('apple'));
    expect(step.authors).toEqual(steps.slice(0, 2).map((item) => item.chatbot));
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

test('test_answers_are_read_in_the_order_of_their_letters', () => {
  for (let index = 0; index < 20; index++) {
    const room = run();
    expect(orderedSteps(room).map((step) => step.chatbot)).toEqual([...room.steps[2]!.authors!, 'gemini']);
    expect(roomToMarkdown(room).match(/^## \w/gm)).toEqual(['## A', '## B', '## 3']);
  }
});

test('test_order_and_letters_stay_the_same_when_the_judge_arrives', () => {
  for (let index = 0; index < 20; index++) {
    const room = run();
    const shown = (steps: typeof room.steps) => orderedSteps({ ...room, steps }).filter((step) => !step.authors).map((step) => [letterOf({ ...room, steps }, step), step.chatbot]);
    expect(shown(room.steps.slice(0, 2))).toEqual(shown(room.steps));
    expect(shown(room.steps).map(([letter]) => letter)).toEqual(['A', 'B']);
  }
});

test('test_pictures_go_to_other_chatbots_as_their_names', () => {
  const room = play(roomOf({ tool: 'compare', evaluator: 'gemini', rounds: 1 }), (turn) => `Pear ${turn}.\n\n![A pear](https://images.openai.com/x)`);
  expect(room.steps[2]!.sent).toContain('[A pear]');
  expect(room.steps[2]!.sent).not.toContain('https:');
});
