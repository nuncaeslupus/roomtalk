import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, test } from 'vitest';
import type { RoomLanguage } from '../../src/core/languages/index.ts';
import { compared, discussed, researched, speak } from '../../scripts/sample-rooms.ts';

const folder = 'scripts/sample-texts';
const files = readdirSync(folder);
const textsOf = (file: string) => JSON.parse(readFileSync(`${folder}/${file}`, 'utf8')) as Record<string, string>;
const source = readFileSync('scripts/sample-rooms.ts', 'utf8');

afterEach(() => speak('en'));

describe.each(files)('the sample texts of %s', (file) => {
  test('translate texts that the rooms still have', () => {
    const lost = Object.keys(textsOf(file)).filter((english) => !source.includes(english.replaceAll('\n', '\\n')));
    expect(lost).toEqual([]);
  });
  test('are the same as in Spanish, the first one', () => expect(Object.keys(textsOf(file)).sort()).toEqual(Object.keys(textsOf('es.json')).sort()));
  test('reach the rooms, and no English is left', () => {
    speak(file.replace('.json', '') as RoomLanguage);
    const said = JSON.stringify([compared(), discussed(), researched()].map(({ question, title, steps }) => [question, title, steps.map(({ answer, chat, part }) => (chat === 'evaluator' || part !== 'brief' ? answer : ''))]));
    expect(said).not.toMatch(/Italian in|Study \*\*|Speaking|Answer [ABC]|agree on|three months|Learning/);
  });
});
