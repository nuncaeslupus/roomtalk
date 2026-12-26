import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, test } from 'vitest';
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
    expect(problems).toEqual([['en', []], ['es', []]]);
  });

  test('test_page_html_has_no_text_outside_locales', () => {
    const { document } = new JSDOM(readFileSync('src/page/page.html', 'utf8')).window;
    const loose = [...document.body.querySelectorAll('*')].filter((element) =>
      [...element.childNodes].some((node) => node.nodeType === 3 && node.nodeValue?.trim()),
    );
    expect(loose.map((element) => element.textContent)).toEqual(['Roomtalk']);
    const known = read('en');
    const unknown = [...document.querySelectorAll('[data-i18n]')].filter((el) => !known[el.getAttribute('data-i18n')!]);
    expect(unknown).toEqual([]);
  });

  test('test_locales_every_text_is_used', () => {
    const source = JSON.stringify(sourceFiles()) + readFileSync('src/manifest.json', 'utf8');
    expect(Object.keys(read('en')).filter((key) => !source.includes(key))).toEqual([]);
  });
});
