import { JSDOM } from 'jsdom';
import { expect, test } from 'vitest';
import { readNotice } from '../../src/core/notice.ts';
import { addNotice } from '../../src/core/room.ts';
import { PLUGINS } from '../../src/plugins/index.ts';
import { roomOf } from './rooms.ts';

const pageOf = (html: string): Document => new JSDOM(html).window.document;

test('test_notice_after_a_reload_is_only_what_the_page_marks_as_one', () => {
  const page = pageOf('<p>Some words of the page</p><div role="alert"><p>Come back another day</p></div>');
  expect(readNotice(page, null, [])).toBe('Come back another day');
  expect(readNotice(page, null, ['**Come back** another day'])).toBeNull();
});

test('test_notice_leaves_out_the_chat_and_puts_the_limit_first', () => {
  const page = pageOf(`<title>Which fruit is best</title><div class="Thinking-box"><p>The user wants to know about fruit</p></div><p>Which fruit is best</p>
    <p>See <span>the study of apples</span> for more</p>${Array.from({ length: 30 }, (_, n) => `<p>Another new line of this page, number ${n}</p>`).join('')}<div>You have reached your limit. Try again later.</div>`);
  expect(readNotice(pageOf('<p>The area of the apple is <span>πr2</span> with its skin</p>'), new Set(), ['The area of the apple is $\\pi r^2$ with its skin'])).toBeNull();
  const notice = readNotice(page, new Set(), ['See [the study of apples](https://example.org/apples) for more'])!;
  expect(notice).toMatch(/^You have reached your limit/);
  expect(notice).not.toMatch(/The user wants|Which fruit|apples/);
});

test('test_notice_is_kept_once_for_each_chatbot', () => {
  const room = addNotice(roomOf(), 'grok', 'Come back another day');
  expect(addNotice(room, 'grok', 'Come back another day')).toBe(room);
  expect(addNotice(room, 'mistral', 'Come back another day').notices).toHaveLength(2);
  expect(addNotice(room, 'grok', undefined)).toBe(room);
});

test('test_mode_is_read_from_the_button_of_each_site', () => {
  const modeOf = (id: string, html: string): string | null | undefined => PLUGINS.find((plugin) => plugin.id === id)!.mode?.(pageOf(html));
  const gemini = '<button data-test-id="bard-mode-menu-button"><span><div><span>Neon</span><span>High</span></div></span></button>';
  expect(modeOf('gemini', gemini)).toBe('Neon High');
  expect(modeOf('gemini', `${gemini}<div data-test-id="deselect-drawer-item-gem-button"></div>`)).toBe('Neon High · Deep Research');
  expect(modeOf('gemini', '<p>Neon</p>')).toBeNull();
  const menu = '<form><button type="button" aria-label="Settings"></button><button type="button" data-menu-trigger="" aria-haspopup="menu">Think<svg><title>x</title></svg></button></form>';
  expect(modeOf('mistral', menu)).toBe('Think');
  const files = '<button data-testid="attach-button" aria-haspopup="menu">Files</button>';
  expect(modeOf('grok', `<form data-composer="">${files}<button aria-haspopup="menu" aria-label="Model: Fast">Fast</button></form>`)).toBe('Fast');
  expect(modeOf('grok', `<form data-composer="">${files}</form>`)).toBeNull();
  const toggle = (name: string, isOn: boolean): string => `<div class="ds-toggle-button" aria-pressed="${isOn}">${name}</div>`;
  expect(modeOf('deepseek', toggle('DeepThink', true) + toggle('Search', false))).toBe('DeepThink ✓ · Search ✗');
  const picker = (inside: string): string => `<form><div data-composer-model-picker=""><span>${inside}</span></div></form>`;
  expect(modeOf('chatgpt', picker('<button aria-pressed="false">Think</button>'))).toBe('Think ✗');
  expect(modeOf('chatgpt', picker('<button>High</button>'))).toBe('High');
  expect(modeOf('chatgpt', '<form></form>')).toBeNull();
});
