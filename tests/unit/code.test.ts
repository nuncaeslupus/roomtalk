import { ROOM_LANGUAGES } from '../../src/core/languages/index.ts';
import { describe, expect, test } from 'vitest';
import { newRoomId, STATUSES, takeCode, withoutCode, withCodeRequest } from '../../src/core/code.ts';

const take = (answer: string) => takeCode(answer, '7k2m', 1);

describe('completion code', () => {
  test.each(STATUSES)('test_code_last_line_is_found_and_removed: %s', (status) => {
    expect(take(`An answer.\n\nRT-7k2m-1-${status}\n`)).toEqual({ status, text: 'An answer.' });
  });

  test.each(['**RT-7k2m-1-done**', '`RT-7k2m-1-done`', 'RT\\-7k2m\\-1\\-done', '  RT-7k2m-1-done  '])(
    'test_code_styled_line_is_found: %s',
    (line) => expect(take(`Text\n${line}`)?.status).toBe('done'),
  );

  test('test_code_quoted_mid_answer_is_ignored', () => {
    expect(take('I will finish with\nRT-7k2m-1-done\nwhen I am ready.')).toBeNull();
    expect(take('I will finish with RT-7k2m-1-done')).toBeNull();
  });

  test.each(['RT-7k2n-1-done', 'RT-7k2m-2-done', 'RT-7k2m-1-finished', 'RT-7k2m-11-done', 'rt-7k2m-1-done', ''])(
    'test_code_of_another_room_turn_or_status_is_ignored: "%s"',
    (line) => expect(take(`Text\n${line}`)).toBeNull(),
  );

  test('test_code_only_answer_gives_empty_text', () => {
    expect(take('RT-7k2m-1-blocked')).toEqual({ status: 'blocked', text: '' });
  });

  test.each(ROOM_LANGUAGES)('test_request_names_every_status_and_is_not_itself_an_answer: %s', (language) => {
    const message = withCodeRequest('Question?', '7k2m', 1, language, true);
    for (const status of STATUSES) expect(message).toContain(`RT-7k2m-1-${status}`);
    expect(message.startsWith('Question?')).toBe(true);
    expect(take(message)).toBeNull();
    // Another round means nothing outside of a discussion.
    const single = withCodeRequest('Question?', '7k2m', 1, language, false);
    expect(single).toMatch(/1-done .+\n.*1-blocked/);
    expect(single).not.toMatch(/-more|-repeating/);
  });

  test('test_room_id_has_four_plain_characters', () => {
    for (let i = 0; i < 200; i++) expect(newRoomId()).toMatch(/^[a-z2-9]{4}$/);
  });
});

test('test_growing_answer_never_shows_the_code', () => {
  for (const end of ['RT-', 'RT-7k2m-1', '`RT-7k2m-1-done`', '**RT-7k2m-1-more**']) expect(withoutCode(`Pear.\n\n${end}`)).toBe('Pear.');
  expect(withoutCode('ART-deco is best')).toBe('ART-deco is best');
});
