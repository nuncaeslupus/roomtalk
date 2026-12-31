import { JSDOM } from 'jsdom';
import { expect, test } from 'vitest';
import { findLimit, limitEnds } from '../../src/core/limit.ts';

/** Thursday 31 December 2026, 14:00. */
const NOW = new Date(2026, 11, 31, 14, 0);
const at = (...parts: [number, number, number, number, number]): number => new Date(...parts).getTime();

test('test_limit_time_is_read_as_sites_write_it', () => {
  const times: [string, number | null][] = [
    ['5-hour limit reached - resets 3pm', at(2026, 11, 31, 15, 0)],
    ["You've reached your weekly limit. It resets Monday at 9:30 AM.", at(2027, 0, 4, 9, 30)],
    ["You've reached your limit until Jan 1, 1:32 PM.", at(2027, 0, 1, 13, 32)],
    ['Please try again after 11:05 AM.', at(2027, 0, 1, 11, 5)],
    ['Try again in 2 hours and 15 minutes', at(2026, 11, 31, 16, 15)],
    ['Has alcanzado el límite. Se restablece a las 18:40', at(2026, 11, 31, 18, 40)],
    ['Has alcanzado el límite hasta el 2 de enero a las 7:00', at(2027, 0, 2, 7, 0)],
    ['Vuelve a intentarlo dentro de 3 horas', at(2026, 11, 31, 17, 0)],
    ['You may try again tomorrow', at(2027, 0, 1, 23, 59)],
    ['You reached your limit of 40 messages', null],
  ];
  for (const [text, expected] of times) expect([text, limitEnds(text, NOW)]).toEqual([text, expected]);
});

test('test_limit_is_found_in_a_notice_and_not_in_the_conversation', () => {
  const doc = (html: string): Document => new JSDOM(html).window.document;
  const notice = '<nav>Limit reached yesterday</nav><main><div>Hello</div><div role="alert"><p>You have hit your limit.</p> <p>Resets at 4 PM</p></div></main>';
  expect(findLimit(doc(notice), ['Hello'], NOW)).toEqual({ ends: at(2026, 11, 31, 16, 0) });
  expect(findLimit(doc('<nav>Limit reached yesterday</nav><main>Hello</main>'), ['Hello'], NOW)).toBeNull();
  const long = `${'Long text about roads. '.repeat(30)} The speed limit was reached.`;
  expect(findLimit(doc(`<main><p>${long}</p><p>The speed limit was reached.</p></main>`), [long], NOW)).toBeNull();
});
