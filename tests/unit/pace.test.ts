import { expect, test } from 'vitest';
import { paceOf } from '../../src/core/pace.ts';

const HOUR = 3_600_000;

test('test_pace_waits_between_messages_and_at_the_limit_of_the_day', () => {
  const now = 100 * HOUR;
  expect(paceOf([], now, 15_000, 3)).toBe('go');
  expect(paceOf([now - 14_000], now, 15_000, 3)).toBe('wait');
  expect(paceOf([now - 15_000], now, 15_000, 3)).toBe('go');
  // The oldest of the three has to be a day old.
  expect(paceOf([now - 5 * HOUR, now - 2 * HOUR, now - HOUR], now, 15_000, 3)).toBe(now + 19 * HOUR);
  expect(paceOf([now - 25 * HOUR, now - 2 * HOUR, now - HOUR], now, 15_000, 3)).toBe('go');
});
