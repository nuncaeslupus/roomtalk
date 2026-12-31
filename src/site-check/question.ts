/** The test question asks for the kinds of content that a plugin must read well. */
export const TEST_CODE = 'RT-test-1-done';

const ITEMS = 'apple pear plum red green blue';

/** Both sites answer it. Gemini refuses one that also asks for a long list of numbers. */
export const TEST_QUESTION =
  `Tell me about three fruits: a short heading, a list with ${ITEMS.split(' ').slice(0, 3).join(', ')}, ` +
  'and a small table with the columns Fruit and Colour. Then show a Python line that prints apple. ' +
  `Finish with this code on its own line: ${TEST_CODE}`;

/** Words that may appear unmasked, because they come from the question. */
export const KNOWN_WORDS: ReadonlySet<string> = new Set([
  ...ITEMS.split(' '),
  ...ITEMS.split(' ').map((word) => word.charAt(0).toUpperCase() + word.slice(1)),
  'Fruit', 'Colour', 'Python', 'python', 'print("apple")', "print('apple')",
  TEST_CODE,
]);
