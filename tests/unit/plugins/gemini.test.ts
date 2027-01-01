// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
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

test('test_gemini_deep_research_is_found_inside_of_another_menu', async () => {
  vi.useFakeTimers();
  document.body.innerHTML = `<simplified-input-menu><button aria-haspopup="menu"></button></simplified-input-menu><div class="cdk-overlay-container"></div>`;
  const box = document.querySelector('.cdk-overlay-container')!;
  const clicked: string[] = [];
  const add = (name: string, more = ''): void => {
    box.insertAdjacentHTML('beforeend', `<gem-menu-item role="menuitem" ${more}>${name}</gem-menu-item>`);
    box.lastElementChild!.addEventListener('click', () => {
      clicked.push(name);
      if (name === 'Más herramientas') add('Deep Research');
    });
  };
  document.querySelector('button')!.addEventListener('click', () => {
    add('Buscar', 'aria-haspopup="false"');
    add('Más herramientas', 'aria-haspopup="menu"');
  });
  const done = gemini.deep!.turnOn(document);
  await vi.advanceTimersByTimeAsync(5_000);
  await done;
  vi.useRealTimers();
  expect(clicked).toEqual(['Más herramientas', 'Deep Research']);
});

test('test_gemini_deep_research_accepts_the_plan_once_and_reads_the_report', () => {
  const answer = (inside: string): string => `<model-response><message-content><div class="markdown"><p>I'm on it.</p>${inside}</div></message-content></model-response>`;
  const box = '<rich-textarea><div contenteditable="true"></div></rich-textarea>';
  const plan = answer('<deep-research-confirmation-widget><gem-button data-test-id="confirm-button"><button>Start</button></gem-button></deep-research-confirmation-widget>');
  document.body.innerHTML = box + plan;
  let clicks = 0;
  document.querySelector('button')!.addEventListener('click', () => clicks++);
  expect([gemini.deep!.advance(document), gemini.deep!.advance(document), clicks]).toEqual(['working', 'working', 1]);

  const card = (state: string): string => answer(`<immersive-entry-chip><gem-processing-card class="${state}"></gem-processing-card></immersive-entry-chip>`);
  document.body.innerHTML = box + plan + card('processing');
  expect([gemini.state(document), gemini.deep!.advance(document)]).toEqual(['writing', 'working']);
  document.body.innerHTML = `${box}${plan}${card('')}<deep-research-immersive-panel><message-content><div class="markdown"><h1>Report</h1></div></message-content></deep-research-immersive-panel>`;
  expect([gemini.state(document), gemini.deep!.advance(document), gemini.read(document).at(-1)!.markdown]).toEqual(['ready', 'report', '# Report']);
  document.body.innerHTML = box + answer('');
  expect(gemini.deep!.advance(document)).toBe('none');
});

test('test_gemini_formulas_keep_their_source', () => {
  document.body.innerHTML = '<model-response><message-content><div class="markdown"><p>It is (<span class="math-inline" data-math="\\beta_1 = 0{,}35">x</span>)</p><div class="math-block" data-math="\\frac{a}{b}">x</div></div></message-content></model-response>';
  expect(gemini.read(document)[0]!.markdown).toBe('It is ($\\beta_1 = 0{,}35$)\n\n$$\\frac{a}{b}$$');
});

test('test_gemini_answer_that_did_not_change_is_not_worked_out_again', () => {
  document.body.innerHTML = '<model-response><message-content><div class="markdown"><p>One</p></div></message-content></model-response>';
  const copies = vi.spyOn(Element.prototype, 'cloneNode');
  const read = (): string => gemini.read(document)[0]!.markdown;
  expect(read()).toBe('One');
  const before = copies.mock.calls.length;
  expect(read()).toBe('One');
  expect(copies.mock.calls.length).toBe(before);
  document.querySelector('p')!.append(' and <b>');
  expect(read()).toContain('One and');
  copies.mockRestore();
});
