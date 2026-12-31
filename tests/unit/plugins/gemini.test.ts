// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { takeCode } from '../../../src/core/code.ts';
import { gemini } from '../../../src/plugins/gemini/index.ts';

const PAGE = readFileSync('tests/pages/gemini.html', 'utf8');
const COMPLETE = 'response-footer gap complete';
const button = (use: string): string => `<gem-icon-button class="send-button ${use}"><button></button></gem-icon-button>`;

function show(use: string, footer: string, page = PAGE): Document {
  document.body.innerHTML = page.replace('{{button}}', use && button(use)).replace('{{footer}}', footer);
  return document;
}

test('test_gemini_state_while_writing_returns_writing', () => {
  expect(gemini.state(show('stop', 'response-footer animated'))).toBe('writing');
});

test('test_gemini_in_a_hidden_tab_is_ready_without_its_mark', () => {
  expect(gemini.state(show('', 'response-footer animated'))).toBe('ready');
});

test('test_gemini_state_when_finished_returns_ready', () => {
  expect(gemini.state(show('', COMPLETE))).toBe('ready');
  expect(gemini.state(show('submit', COMPLETE))).toBe('ready');
});

test('test_gemini_state_of_strange_pages_is_never_ready', () => {
  expect(gemini.state(show('', '', '<main>Something new</main>'))).toBe('unknown');
  expect(gemini.state(show('', '', '<a href="https://accounts.google.com/ServiceLogin?x">x</a>'))).toBe('login');
});

test('test_gemini_read_returns_question_and_markdown_answer', () => {
  const [question, answer] = gemini.read(show('', COMPLETE));
  expect(question).toEqual({ role: 'user', markdown: 'Which fruit is best?\n\nRT-7k2m-1-done if nothing is left' });
  expect(takeCode(answer!.markdown, '7k2m', 1)).toEqual({
    status: 'done',
    text: `## Easiest Fruit: Plum

Among them, **plums** are easiest.

1. **Plum:** Fruits fastest.
2. **Pear:** Fewer pests.

| Fruit | Years |
| --- | --- |
| Plum | ~2–4 years |

\`\`\`python
if plum:
    print("Plum")
\`\`\``,
  });
});

test('test_gemini_line_breaks_inside_a_paragraph_are_kept', () => {
  const lines = '<p><b>My answer</b>\nUna para Juan,\notra para Pedro.\nRT-7k2m-1-done</p>';
  const page = `<model-response><message-content><div class="markdown">${lines}</div></message-content></model-response>`;
  document.body.innerHTML = page;
  expect(takeCode(gemini.read(document)[0]!.markdown, '7k2m', 1)).toEqual({
    status: 'done',
    text: '**My answer**  \nUna para Juan,  \notra para Pedro.',
  });
});

test('test_gemini_chat_id_comes_from_the_address', () => {
  expect(gemini.chatIdFrom('https://gemini.google.com/app/00aa11bb22cc33dd')).toBe('00aa11bb22cc33dd');
  expect(gemini.chatIdFrom('https://gemini.google.com/app')).toBeNull();
});

test('test_gemini_pictures_from_the_web_are_kept', () => {
  const picture = '<div class="attachment-container search-images"><response-element><single-image><button class="image-button"><img alt="A bay horse" src="https://encrypted-tbn0.gstatic.com/licensed-image?q=x"></button><div class="caption">A bay horse<span>Getty</span></div></single-image></response-element></div>';
  document.body.innerHTML = `<model-response><message-content><div class="markdown"><p>Bay:</p>${picture}<h3>Roan</h3></div></message-content></model-response>`;
  expect(gemini.read(document)[0]!.markdown).toBe('Bay:\n\n![A bay horse](https://encrypted-tbn0.gstatic.com/licensed-image?q=x)\n\n### Roan');
});
