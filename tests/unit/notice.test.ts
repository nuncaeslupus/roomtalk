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
});
