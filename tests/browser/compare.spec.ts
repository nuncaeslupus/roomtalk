import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { chatPage, GOOD, launch, readRooms, start, waitForStatus } from './extension.ts';

test('test_compare_runs_from_start_to_result_without_clicks', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  await home.locator('[name=question]').fill('Which fruit is best?');
  await home.locator('[name=evaluator]').selectOption('gemini');
  await home.locator('[name=terms]').check();
  await home.locator('#new-room button').click();
  await waitForStatus(home, 'done');

  await expect(home.locator('#steps article')).toHaveCount(3);
  const boxes = await Promise.all([0, 1, 2].map((index) => home.locator('#steps article').nth(index).boundingBox()));
  expect(boxes[0]!.y).toBe(boxes[1]!.y);
  expect(boxes[2]!.y).toBeGreaterThan(boxes[1]!.y);
  await expect(home.locator('#steps article').nth(2)).toContainText(/A = (ChatGPT, B = Gemini|Gemini, B = ChatGPT)/);

  const download = home.waitForEvent('download');
  await home.locator('#file-text').click();
  expect(readFileSync(await (await download).path(), 'utf8')).toContain('# Which fruit is best?');
  await context.close();
});

test('test_list_searches_archives_and_deletes', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  for (const question of ['¿Qué limón es mejor?', 'Which pear is best?']) {
    const id = await start(home, { tool: 'compare', question, rounds: 1 });
    await waitForStatus(home, 'done', { id });
  }
  const rows = home.locator('#room-list li');
  await expect(rows).toHaveCount(2);
  await home.locator('#search').fill('mejor limon');
  await expect(rows).toHaveCount(1);

  await rows.locator('a').click();
  await home.locator('#archive').click();
  await expect(home.locator('#restore')).toBeVisible();
  await home.locator('#back').click();
  await expect(rows).toHaveCount(0);
  await home.locator('#show-archived').check();
  await expect(rows).toHaveCount(1);

  await rows.locator('a').click();
  await home.locator('#delete').click();
  await home.locator('#delete-dialog button.quiet').click();
  expect(await readRooms(home)).toHaveLength(2);
  await home.locator('#delete').click();
  await home.locator('#delete-dialog button[value=delete]').click();
  await expect.poll(async () => (await readRooms(home)).length).toBe(1);
  await expect(home.locator('#all-rooms')).toBeVisible();
  await context.close();
});
