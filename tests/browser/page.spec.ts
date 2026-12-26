import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { chatPage, launch, order, sentMessages, waitForStatus } from './extension.ts';

const GOOD = "return 'Apple ' + turn + '\\nRT-' + room + '-' + turn + '-done';";

test('test_page_start_runs_to_download_without_clicks', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  await home.locator('[name=question]').fill('Which fruit is best?');
  await home.locator('[name=first]').selectOption('gemini');
  await home.locator('[name=terms]').check();
  await home.locator('#new-room button').click();
  await expect(home.locator('#new-room')).toBeHidden();
  await expect(home.locator('#new-room')).toBeVisible({ timeout: 60_000 });

  const waiting = home.waitForEvent('download');
  await home.locator('#file-text').click();
  const text = readFileSync(await (await waiting).path(), 'utf8');
  expect(text).toMatch(/^# Which fruit is best\?\n\n## 1\. Gemini\n\nApple 1\n\n## 2\. ChatGPT\n\nApple 2[^]*## 4\. ChatGPT\n\nApple 4\n$/);
  await context.close();
});

test('test_page_several_rooms_pause_skip_and_continue', async () => {
  test.setTimeout(150_000);
  // The first room of ChatGPT never gives its code; the others are good.
  const { context, home } = await launch('dist-pretend', chatPage(`
    if (location.host === 'chatgpt.com') localStorage.first ??= room;
    if (localStorage.first === room) return 'Half';
    ${GOOD}`));
  await home.locator('[name=question]').fill('Which fruit is best?');
  await home.locator('[name=rooms]').fill('2');
  await home.locator('[name=terms]').check();
  await home.locator('#new-room button').click();
  await expect(home.locator('#skip')).toBeVisible({ timeout: 60_000 });
  await home.locator('#skip').click();
  await waitForStatus(home, 'done', 60_000);
  const batch = await home.evaluate(async () => (await chrome.storage.local.get('batch')).batch as { results: { status: string; pauses: string[] }[] });
  expect(batch.results.map((item) => [item.status, item.pauses])).toEqual([['stopped', ['no-code']], ['done', []]]);
  expect(await sentMessages(context)).toHaveLength(4);
  await order(home, { order: 'stop' });
  await context.close();
});
