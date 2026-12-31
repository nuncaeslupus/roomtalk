// Takes the pictures of the README from the real page, with sample texts: pnpm build && node scripts/take-pictures.ts
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { compared, researched } from './sample-rooms.ts';

const extension = resolve('dist');
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'roomtalk-')), {
  channel: 'chromium', locale: 'en-US', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2,
  args: ['--lang=en-US', '--proxy-server=http://127.0.0.1:9', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
const page = await context.newPage();
const home = `chrome-extension://${new URL(worker.url()).host}/page.html`;
for (const [name, room] of [['compare', compared()], ['research', researched()]] as const) {
  // Written once the page is open, so that Roomtalk does not go on with a room that is not real.
  await page.goto(home);
  await page.evaluate((one) => chrome.storage.local.set({ [`room:${one.id}`]: one }), room);
  await page.setViewportSize({ width: name === 'research' ? 1440 : 1280, height: name === 'research' ? 1120 : 800 });
  await page.goto(`${home}#room-${room.id}`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `docs/${name}.png` });
}
await context.close();
