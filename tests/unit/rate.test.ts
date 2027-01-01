import { expect, test } from 'vitest';
import { createRoom, type Room } from '../../src/core/room.ts';
import { canAskRating, ratingAddress } from '../../src/page/rate.ts';

test.each([
  ['ahmhfleehdofmhcfgpbglkonoikmmojn', 'chromewebstore.google.com'],
  ['baghhdigfeblahppnaclcenhmafehghf', 'microsoftedge.microsoft.com'],
  ['roomtalk@nuncaeslupus.github.io', 'addons.mozilla.org'],
  ['noalbaibfkhgkeniemhahcngibeoepic', 'chromewebstore.google.com'],
])('test_rating_goes_to_the_store_of_the_copy: %s', (id, host) => {
  expect(new URL(ratingAddress(id)).host).toBe(host);
});

test('test_rating_is_asked_only_after_some_rooms_that_went_well', () => {
  const room = createRoom({ tool: 'compare', question: 'Which?', language: 'en', chatbots: ['chatgpt', 'gemini'], evaluator: null, rounds: 1 });
  const done: Room = { ...room, status: 'done' };
  const stopped: Room = { ...room, status: 'stopped' };
  expect(canAskRating(done, [done, done, done])).toBe(true);
  expect(canAskRating(done, [done, done, stopped])).toBe(false);
  for (const status of ['waiting', 'running', 'paused', 'stopped'] as const) expect(canAskRating({ ...room, status }, [done, done, done]), status).toBe(false);
  expect(canAskRating({ ...done, archived: true }, [done, done, done])).toBe(false);
});
