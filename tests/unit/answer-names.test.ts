import { describe, expect, test } from 'vitest';
import { answerLetters } from '../../src/core/answer-names.ts';

/** The text with each letter that was found between brackets. */
const marked = (text: string, isAlone = false, count = 6): string => {
  const places = answerLetters(text, count, isAlone);
  return [...text].map((char, index) => (places.includes(index) ? `[${char}]` : char)).join('');
};

describe('the letters of the answers in what a judge writes', () => {
  test.each([
    ['La respuesta C es la mejor.', 'La respuesta [C] es la mejor.'],
    ['Las respuestas A, B y D coinciden', 'Las respuestas [A], [B] y [D] coinciden'],
    ['La A es la mejor, y la B es corta.', 'La [A] es la mejor, y la [B] es corta.'],
    ['Answer A is better than B.', 'Answer [A] is better than [B].'],
    ['A is the best because it is short.', '[A] is the best because it is short.'],
    ['A and B agree. C: too short', '[A] and [B] agree. [C]: too short'],
    ['Answers A, B, and C', 'Answers [A], [B], and [C]'],
  ])('test_letters_found: %s', (text, expected) => expect(marked(text)).toBe(expected));

  test.each([
    'A good answer has examples.', 'A pesar de todo, es buena.', 'Protágoras (siglo V a. C.) dijo', 'La vitamina C es buena.', 'Vitamin C is good.',
    'entre A Coruña y Madrid', 'la C++ de siempre', 'Hepatitis B and C', 'Es del año 400 a. C: nada', 'Plan B',
  ])('test_letters_ignored: %s', (text) => expect(marked(text)).toBe(text));

  test('test_letters_alone_only_in_a_cell_or_bold', () => {
    expect(marked('B:', true)).toBe('[B]:');
    expect(marked('B')).toBe('B');
  });

  test('test_letters_only_of_answers_that_exist', () => expect(marked('Answer C', false, 2)).toBe('Answer C'));
});
