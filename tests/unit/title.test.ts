import { expect, test } from 'vitest';
import { isWhole, titleOf } from '../../src/core/title.ts';

test('test_title_of_a_short_question_is_the_question', () => {
  expect(titleOf(' Which fruit is best? ')).toBe('Which fruit is best?');
  expect(isWhole(' Which fruit is best? ')).toBe(true);
});

test('test_title_of_a_long_prompt_is_its_first_sentence', () => {
  expect(titleOf('\n# Study of heat pumps in cold places.\nYou are an expert.\n- Look at costs')).toBe('Study of heat pumps in cold places…');
  expect(titleOf('Compare version 2.5 with 3.0 for me. Then say which one is cheaper.')).toBe('Compare version 2.5 with 3.0 for me…');
  expect(titleOf('Which fruit is best? Look at the price.')).toBe('Which fruit is best?…');
  expect(titleOf('Hi. Which fruit is best?')).toBe('Hi. Which fruit is best?');
});

test('test_title_is_cut_between_words', () => {
  const title = titleOf('word '.repeat(100));
  expect(title).toMatch(/^(word )+word…$/);
  expect(title.length).toBeLessThanOrEqual(71);
  expect(titleOf('x'.repeat(500))).toHaveLength(71);
});
