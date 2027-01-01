import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { downloadsOf, fromShort, mergeTraffic, readCsv, render, writeCsv } from '../../scripts/stats.mjs';

const day = (date: string, count: number, uniques: number) => ({ timestamp: `${date}T00:00:00Z`, count, uniques });
const row = (date: string, Views: number) => ({ date, Views, Visitors: 1, Clones: 0, Cloners: 0 });

test('test_old_visits_stay_and_new_ones_replace_the_same_day', () => {
  const rows = mergeTraffic([row('2026-12-01', 5), row('2026-12-20', 1)], [day('2026-12-20', 9, 3)], [day('2026-12-21', 2, 2)]);
  expect(rows).toEqual([
    row('2026-12-01', 5),
    { date: '2026-12-20', Views: 9, Visitors: 3, Clones: 0, Cloners: 0 },
    { date: '2026-12-21', Views: 0, Visitors: 0, Clones: 2, Cloners: 2 },
  ]);
});

test('test_saved_numbers_are_read_back', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'stats-')), 'history.csv');
  expect(readCsv(file)).toEqual([]);
  writeCsv(file, ['date', 'Chrome', 'Edge'], [{ date: '2026-12-31', Chrome: 0, Edge: null }]);
  expect(readCsv(file)).toEqual([{ date: '2026-12-31', Chrome: '0', Edge: '' }]);
});

test('test_store_numbers_and_downloads_are_counted', () => {
  expect(['87', '1.2k', '3M', 'not found'].map(fromShort)).toEqual([87, 1200, 3_000_000, null]);
  const assets = [{ name: 'roomtalk.zip', download_count: 4 }, { name: 'sums.txt', download_count: 9 }];
  expect(downloadsOf([{ tag_name: 'v1', assets }])).toEqual([['v1', 4]]);
});

test('test_the_page_works_with_nothing_and_shows_outside_text_as_text', () => {
  const nothing = render({ today: '2026-12-31', downloads: null, users: {}, history: [], traffic: null });
  expect(nothing).toContain('not in any store yet');
  expect(nothing).not.toMatch(/NaN|undefined|null/);

  const traffic = { rows: [row('2026-12-30', 1), row('2026-12-31', 2)], referrers: [['<script>x</script>', 1]], paths: [] };
  const history = [{ date: '2026-12-30', Chrome: '' }, { date: '2026-12-31', Chrome: 7 }];
  const full = render({ today: '2026-12-31', downloads: [], users: { Chrome: 7 }, history, traffic });
  expect(full).not.toContain('<script');
  expect(full).not.toMatch(/NaN|undefined|null/);
  expect(full).toContain('Chrome users');
});
