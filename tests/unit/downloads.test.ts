import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { downloadOf, formatsOf } from '../../src/core/downloads.ts';
import { fullRun } from './research-room.ts';
import { play, roomOf } from './rooms.ts';

test('test_downloads_of_a_room_are_whole_and_nothing_in_the_page_is_active', () => {
  const room = play(roomOf({ tool: 'compare', rounds: 1, question: 'Which <b>fruit</b>?' }), () => 'Pear <script>alert(1)</script> ![photo](https://example.com/a.png)');
  expect(formatsOf(room)[0]).toBe('md');
  expect(formatsOf(room)).not.toContain('arsenal');
  expect(downloadOf(room, 'md').name).toMatch(/\.md$/);
  expect(JSON.parse(downloadOf(room, 'json').text)).toEqual(JSON.parse(JSON.stringify(room)));
  const { name, text } = downloadOf(room, 'html');
  expect(name).toMatch(/\.html$/);
  expect(text).toContain('Pear &lt;script&gt;');
  expect(text).not.toMatch(/<script|<img|<b>/);
  expect(downloadOf(room, 'pdf').text).toBe(text);
});

test('test_downloads_of_a_research_have_a_name_and_a_text_for_each_format', () => {
  const room = fullRun();
  const files = formatsOf(room).map((format) => ({ format, ...downloadOf(room, format) }));
  const base = files[0]!.name.replace(/\.html$/, '');
  expect(files.map(({ format, name }) => [format, name])).toEqual([
    ['html', `${base}.html`], ['pdf', `${base}.html`], ['md', `${base}.md`], ['json', `roomtalk-${room.id}.json`],
    ['arsenal', `${base}-claude-arsenal.md`], ['buddy', `${base}-source.md`],
  ]);
  for (const { text } of files) expect(text).toContain('Long answer 1');
  // The one to read has nothing of the machinery of research-buddy.
  expect(files[2]!.text).not.toContain('<!-- @');
});

test('test_page_has_no_id_twice', () => {
  const ids = [...readFileSync('src/page/page.html', 'utf8').matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
});
