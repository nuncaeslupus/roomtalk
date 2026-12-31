import MarkdownIt from 'markdown-it';
import { expect, test } from 'vitest';
import { tidyMarkdown } from '../../src/core/tidy-markdown.ts';

const cellsOf = (text: string): number[] => {
  const html = new MarkdownIt().render(tidyMarkdown(text));
  return [...html.matchAll(/<tr>.*?<\/tr>/gs)].map(([row]) => [...row.matchAll(/<t[hd]/g)].length);
};

test('test_table_whose_titles_have_bars_in_brackets_is_drawn', () => {
  const pairs = '| T | 20 % (g/kg | g/m³) | 30 % (g/kg | g/m³) |\n| --- | --- | --- |\n';
  expect(cellsOf(`${pairs}| 18 | 2,54 | 3,07 | 3,82 | 4,61 |`)).toEqual([5, 5]);
  expect(cellsOf(`${pairs}| 18 | 2,54 | 3,82 |`)).toEqual([3, 3]);
  expect(cellsOf('| A | B |\n|---|---|\n| 1 | 2 | 3 |')).toEqual([3, 3]);
});

test('test_good_table_and_code_stay_as_they_are', () => {
  for (const text of ['| A | B |\n|:--|--:|\n| 1 | 2 |', '```\n| a | b | c |\n|---|---|\n$x^2$\n```', 'It is `$x^2$`', 'From $5 to $10, or $5 and $10_a'])
    expect(tidyMarkdown(text)).toBe(text);
});

test('test_formulas_are_plain_text', () => {
  expect(tidyMarkdown('($P = 101{,}325\\text{ kPa}$), $e_s(T)$: $2{,}064\\text{ kPa}$')).toBe('(P = 101,325 kPa), eₛ(T): 2,064 kPa');
  expect(tidyMarkdown('$W = 621{,}98 \\cdot e / (P - e)$ ($\\text{g/m}^3$)')).toBe('W = 621,98 · e / (P - e) (g/m³)');
  expect(tidyMarkdown('$\\rho_v = \\frac{a + b}{T}$ and $\\beta$')).toBe('ρᵥ = (a + b)/T and β');
  expect(tidyMarkdown('$\\weird{x}$')).toBe('$\\weird{x}$');
});
