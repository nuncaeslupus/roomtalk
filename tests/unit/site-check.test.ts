// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { maskAddress, maskElement } from '../../src/site-check/mask.ts';
import { KNOWN_WORDS, testQuestion } from '../../src/site-check/question.ts';

const PRIVATE = ['Maria', 'Lopez', 'maria.lopez', 'divorce', 'Budget', '6812ab34', '99887766', 'token'];

function page(): Element {
  document.body.innerHTML = `
    <!-- Maria Lopez -->
    <script>window.user = "Maria Lopez"</script>
    <nav><a href="https://chatgpt.com/c/6812ab34-aaaa-4bbb-8ccc-0123456789ab?token=1" title="divorce papers" aria-label="Open divorce papers">divorce papers</a></nav>
    <button data-testid="profile-button" aria-label="Maria Lopez" data-email="maria.lopez@example.com" data-user-99887766="a"><img alt="Maria" src="https://example.com/maria.lopez.png"></button>
    <input value="Budget" placeholder="Budget Maria">
    <main><div class="markdown prose" id="message-6812ab34-aaaa-4bbb-8ccc-0123456789ab" data-message-author-role="assistant" aria-busy="true">
      <h2>Budget for Maria</h2><p>apple</p><table><tr><td>Fruit</td></tr></table><p>RT-test-1-done</p>
    </div></main><div id="host"></div>`;
  document.querySelector('#host')!.attachShadow({ mode: 'open' }).innerHTML = '<p class="inner">Maria</p>';
  return document.body;
}

test('test_report_page_with_names_masks_all_text', () => {
  const copy = maskElement(page(), KNOWN_WORDS);
  expect(PRIVATE.filter((word) => copy.toLowerCase().includes(word.toLowerCase()))).toEqual([]);
});

test('test_report_keeps_the_structure_a_plugin_needs', () => {
  const copy = maskElement(page(), KNOWN_WORDS);
  for (const part of ['class="markdown prose"', 'data-message-author-role="assistant"', 'aria-busy="true"', '<p>apple</p>', '<td>Fruit</td>', 'RT-test-1-done', 'data-testid="profile-button"', 'href="/c/x"', '<shadow-root><p class="inner">x</p>']) {
    expect(copy).toContain(part);
  }
});

test('test_report_long_menu_keeps_only_examples', () => {
  document.body.innerHTML = `<nav>${'<a>x</a>'.repeat(50)}</nav><main>${'<p>x</p>'.repeat(50)}</main>`;
  const copy = maskElement(document.body, KNOWN_WORDS);
  expect(copy.match(/<a>/g)).toHaveLength(5);
  expect(copy.match(/<p>/g)).toHaveLength(50);
});

test('test_address_keeps_only_the_kind_of_page', () => {
  expect(maskAddress('https://gemini.google.com/app/a1b2c3?x=Maria#Lopez')).toBe('/app/x');
});

test('test_question_is_one_line_and_asks_for_its_own_code', () => {
  expect(testQuestion(2)).toMatch(/^[^\n]+RT-test-2-done$/);
});
