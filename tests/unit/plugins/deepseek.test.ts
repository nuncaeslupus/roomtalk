// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { deepseek } from '../../../src/plugins/deepseek/index.ts';

const box = (off: boolean): string => `<div><textarea></textarea><div role="button" class="ds-button ds-button--primary ds-button--circle${off ? ' ds-button--disabled' : ''}"></div></div>`;
const BAR = '<div class="ds-flex"><div role="button" class="ds-button">Copy</div></div>';
const QUESTION = `<div data-virtual-list-item-key="-2"><div class="ds-message"><div class="ds-collapsible-text"><span>Which fruit is best?
RT-7k2m-1-done if nothing is left</span></div></div>${BAR}</div>`;
const answer = (body: string, isDone: boolean): string => `<div data-virtual-list-item-key="2"><div class="ds-message">${body}</div>${isDone ? BAR : ''}</div>`;
const BODY = `<div class="ds-think-content"><div class="ds-markdown"><p>Secret thought</p></div></div>
<div class="ds-markdown ds-assistant-message-main-content"><p class="ds-markdown-paragraph"><span>Plums are </span><strong>easy</strong><a href="https://plum.example"><span class="ds-markdown-cite">-1</span></a>:</p><div class="md-code-block"><div class="md-code-block-banner-wrap"><span>python</span><div role="button">Copy</div></div><pre><span>print</span>("plum")
</pre></div><p>RT-7k2m-1-done</p></div>`;

function show(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

test('test_deepseek_state', () => {
  expect(deepseek.state(show(box(true)))).toBe('ready');
  expect(deepseek.state(show(QUESTION + answer('', false) + box(false)))).toBe('writing');
  expect(deepseek.state(show(QUESTION + answer(BODY, false) + box(false)))).toBe('writing');
  expect(deepseek.state(show(QUESTION + answer(BODY, true) + box(true)))).toBe('ready');
  expect(deepseek.state(show('<input type="password">'))).toBe('login');
  expect(deepseek.state(show('<main>Something new</main>'))).toBe('unknown');
});

test('test_deepseek_read_leaves_out_reasoning_and_source_marks', () => {
  expect(deepseek.read(show(QUESTION + answer(BODY, true) + box(true)))).toEqual([
    { role: 'user', markdown: 'Which fruit is best?\nRT-7k2m-1-done if nothing is left' },
    { role: 'assistant', markdown: 'Plums are **easy**:\n\n```python\nprint("plum")\n```\n\nRT-7k2m-1-done' },
  ]);
});

test('test_deepseek_stops_only_while_it_writes', () => {
  let clicks = 0;
  const press = (html: string): number => {
    show(html).querySelector('.ds-button--circle')!.addEventListener('click', () => clicks++);
    deepseek.stop(document);
    return clicks;
  };
  expect(press(QUESTION + answer(BODY, true) + box(true))).toBe(0);
  expect(press(QUESTION + answer(BODY, false) + box(false))).toBe(1);
});

test('test_deepseek_chat_id_comes_from_the_address', () => {
  expect(deepseek.chatIdFrom('https://chat.deepseek.com/a/chat/s/0a1b2c3d-1111-4222-8333-444455556666')).toBe('0a1b2c3d-1111-4222-8333-444455556666');
  expect(deepseek.chatIdFrom('https://chat.deepseek.com/')).toBeNull();
});
