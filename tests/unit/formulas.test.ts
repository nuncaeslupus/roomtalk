import { JSDOM } from 'jsdom';
import { expect, test } from 'vitest';
import { lettersOf } from '../../src/core/formulas.ts';
import { safeMarkdown } from '../../src/core/safe-markdown.ts';
import { tidyMarkdown } from '../../src/core/tidy-markdown.ts';
import { toMarkdown } from '../../src/plugins/markdown.ts';

const draw = (text: string): Document => new JSDOM(safeMarkdown().render(text)).window.document;
const mathOf = (text: string): string[] => [...draw(text).querySelectorAll('math')].map((math) => math.textContent);
const read = (html: string): string => toMarkdown(new JSDOM(`<div>${html}</div>`).window.document.querySelector('div')!, () => {});
const katex = (tex: string): string => `<span class="katex"><span><math><semantics><mi>x</mi><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span><span aria-hidden="true">x</span></span>`;

test('test_formulas_are_drawn_with_the_marks_of_every_chatbot', () => {
  for (const text of ['a ($\\beta = 2$, b)', 'a \\(\\beta = 2\\) b', 'a \\\\(\\beta = 2\\\\) b', '- a\n  $$\n  \\beta = 2\n  $$', '\\[\n\\beta = 2\n\\]', '\\\\\\[\n\\beta = 2\n\\\\\\]', 'Text:\n\\[ \\beta = 2 \\]', 'a $$\\beta = 2$$ b'])
    expect(mathOf(text), text).toEqual(['β=2']);
  expect(mathOf('$35$, $x$, $n > 5$ and $x+y$')).toEqual(['35', 'x', 'n>5', 'x+y']);
  expect(mathOf('$$\n\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}\n$$')).toHaveLength(1);
});

test('test_formula_of_a_saved_room_loses_the_marks_of_markdown', () => {
  expect(mathOf('($\\\\beta = 0{,}35$, IC 90 % \\[0,25; 0,45\\]) and $\\\\Delta\\\\beta\\_1$')).toEqual(['β=0,35', 'Δβ1']);
});

test('test_formula_with_bars_is_drawn_in_a_table', () => {
  expect(mathOf(tidyMarkdown('| A | B |\n|---|---|\n| $|x|$ | 2 |'))).toEqual(['|x|']);
});

test('test_prices_code_and_brackets_are_not_formulas', () => {
  for (const text of ['From $5 to $10, or $5 and $10_a', '$5-$10', 'US$5 and US$6', '5$ or 6$', '$5 (or 6$)', '`$x^2$`', '```\n$x^2$\n```', '\\$5 and \\$6', '$5 for one_thing and 6$', '$HOME and $PATH', 'a \\[n = 20\\] b', '\\[see this\\]'])
    expect(mathOf(text), text).toEqual([]);
  expect(draw('\\[n = 20\\] of them').body.textContent.trim()).toBe('[n = 20] of them');
});

test('test_formula_with_a_mistake_stays_readable_and_nothing_in_it_is_active', () => {
  expect(draw('$\\weird{x}$').body.textContent.trim()).toBe('$\\weird{x}$');
  const page = draw('$\\href{javascript:x()}{a}$ $\\includegraphics{https://bad.example/a.png}$ $\\text{<img src=x onerror=y>}$ $\\weird{<script>x</script>}$');
  expect(page.querySelectorAll('a[href^="javascript"], img, script, [onerror]')).toHaveLength(0);
});

test('test_formula_of_a_site_keeps_its_source', () => {
  expect(read(`<p>a ${katex('\\beta_1 = [x]')} b</p>`)).toBe('a $\\beta_1 = [x]$ b');
  expect(read(`<p><span class="katex-display">${katex('\\sum_i x_i')}</span></p>`)).toBe('$$\\sum_i x_i$$');
  expect(read(`<table><thead><tr><th>A</th></tr></thead><tbody><tr><td><b>is</b> ${katex('|x_1|')} m</td></tr></tbody></table>`)).toContain('| is $\\vert{}x_1\\vert{}$ m |');
});

test('test_formulas_can_be_plain_letters', () => {
  expect(lettersOf('($P = 101{,}325\\text{ kPa}$), $e_s(T)$: $2{,}064\\text{ kPa}$')).toBe('(P = 101,325 kPa), eₛ(T): 2,064 kPa');
  expect(lettersOf('$W = 621{,}98 \\cdot e / (P - e)$ ($\\text{g/m}^3$)')).toBe('W = 621,98 · e / (P - e) (g/m³)');
  expect(lettersOf('$\\rho_v = \\frac{a + b}{T}$ and $\\beta$')).toBe('ρᵥ = (a + b)/T and β');
  expect(lettersOf('$\\weird{x}$')).toBe('$\\weird{x}$');
});
