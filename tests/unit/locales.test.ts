import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, test } from 'vitest';
import { fill, ROOM_LANGUAGES, ROOM_TEXTS, roomLanguageOf } from '../../src/core/languages/index.ts';
import { PAGE_LANGUAGES } from '../../src/shared/i18n.ts';
import { sourceFiles } from '../../scripts/permission-guard.mjs';

type Messages = Record<string, { message: string; placeholders?: Record<string, { content: string }> }>;
const read = (locale: string): Messages => JSON.parse(readFileSync(`src/_locales/${locale}/messages.json`, 'utf8'));

function localeProblems(base: Messages, other: Messages): string[] {
  const keys = new Set([...Object.keys(base), ...Object.keys(other)]);
  return [...keys].filter(
    (key) =>
      !base[key]?.message.trim() ||
      !other[key]?.message.trim() ||
      JSON.stringify(base[key].placeholders) !== JSON.stringify(other[key].placeholders),
  );
}

describe('visible texts', () => {
  test('test_locales_missing_key_fails', () => {
    expect(localeProblems({ a: { message: 'A' }, b: { message: 'B' } }, { a: { message: 'A' } })).toEqual(['b']);
  });

  test('test_locales_all_languages_have_every_text', () => {
    const problems = readdirSync('src/_locales').map((locale) => [locale, localeProblems(read('en'), read(locale))]);
    expect(problems).toEqual([...PAGE_LANGUAGES].sort().map((locale) => [locale, []]));
  });

  test('test_locales_keep_the_values_of_each_text', () => {
    const base = read('en');
    const places = (text: string): string => (text.match(/\$\w+\$|\$\d/g) ?? []).map((place) => place.toUpperCase()).sort().join();
    const lost = PAGE_LANGUAGES.flatMap((locale) => Object.entries(read(locale)).filter(([key, { message }]) => places(message) !== places(base[key]!.message)).map(([key]) => `${locale} ${key}`));
    expect(lost).toEqual([]);
  });

  test('test_room_texts_are_whole_in_every_language', () => {
    expect(ROOM_LANGUAGES.map((language) => (language === 'pt' ? 'pt_PT' : language.replace('-', '_'))).sort()).toEqual(PAGE_LANGUAGES);
    const flat = (texts: object): [string, string][] => Object.entries(texts).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : flat(value as object)));
    const places = (text: string): string => (text.match(/\{\w+\}/g) ?? []).sort().join();
    const base = flat(ROOM_TEXTS.en).map(([key, text]) => [key, places(text)]);
    for (const language of ROOM_LANGUAGES) {
      expect(flat(ROOM_TEXTS[language]).map(([key, text]) => [key, places(text)]), language).toEqual(base);
      expect(flat(ROOM_TEXTS[language]).filter(([, text]) => !text.trim()), language).toEqual([]);
    }
  });

  test('test_a_text_never_reads_a_place_in_a_value', () => {
    expect(fill('{question} / {answer}', { question: '{answer} $&', answer: 'fig' })).toBe('{answer} $& / fig');
  });

  test.each([['pt-PT', 'pt'], ['pt-BR', 'pt-BR'], ['zh', 'zh-CN'], ['zh-Hant', 'zh-TW'], ['zh-HK', 'zh-TW'], ['de-AT', 'de'], ['es-419', 'es'], ['sv', undefined]])('test_room_language_of: %s', (tag, expected) => {
    expect(roomLanguageOf(tag)).toBe(expected);
  });

  test('test_page_html_has_no_text_outside_locales', () => {
    const { document } = new JSDOM(readFileSync('src/page/page.html', 'utf8')).window;
    const loose = [...document.body.querySelectorAll('*')].filter((element) =>
      [...element.childNodes].some((node) => node.nodeType === 3 && node.nodeValue?.trim()),
    );
    expect(loose.map((element) => element.textContent)).toEqual(['Roomtalk', 'GitHub']);
    const known = read('en');
    const unknown = [...document.querySelectorAll('[data-i18n]')].filter((el) => !known[el.getAttribute('data-i18n')!]);
    expect(unknown).toEqual([]);
  });

  test('test_locales_every_text_is_used', () => {
    const source = JSON.stringify(sourceFiles()) + readFileSync('src/manifest.json', 'utf8');
    expect(Object.keys(read('en')).filter((key) => !source.includes(key))).toEqual([]);
  });
});
