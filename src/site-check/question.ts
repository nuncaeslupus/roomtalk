/** The test question asks for the kinds of content that a plugin must read well. */
export const TEST_CODES = ['RT-test-1-done', 'RT-test-2-done'] as const;

const ITEMS = 'apple pear plum red green blue';

export function testQuestion(turn: 1 | 2): string {
  return (
    `This is a format test. Answer with: a heading, a list with the words ${ITEMS.split(' ').slice(0, 3).join(', ')}, ` +
    'a table with the columns Fruit and Colour and three rows, a Python code block that prints apple, ' +
    'the numbers from 1 to 30 in words, one per line, ' +
    `and a last line that contains only this code: ${TEST_CODES[turn - 1]}`
  );
}

/** Words that may appear unmasked, because they come from the question. */
export const KNOWN_WORDS: ReadonlySet<string> = new Set([
  ...ITEMS.split(' '),
  ...ITEMS.split(' ').map((word) => word.charAt(0).toUpperCase() + word.slice(1)),
  'Fruit', 'Colour', 'Python', 'python', 'print("apple")', "print('apple')",
  ...TEST_CODES,
]);
