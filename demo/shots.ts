// Photographs the real page for the video, with sample texts: pnpm build && node demo/shots.ts
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import type { Room } from '../src/core/room.ts';
import { compared, comparing, discussed, discussing, QUESTION, researched } from '../scripts/sample-rooms.ts';

const out = 'demo/assets';
mkdirSync(out, { recursive: true });
copyFileSync('src/icons/logo.svg', `${out}/logo.svg`);
const extension = resolve('dist');
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'roomtalk-')), {
  channel: 'chromium', locale: 'en-US', viewport: { width: 1280, height: 1500 }, deviceScaleFactor: 2, reducedMotion: 'reduce',
  args: ['--lang=en-US', '--proxy-server=http://127.0.0.1:9', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
const page = await context.newPage();
const home = `chrome-extension://${new URL(worker.url()).host}/page.html`;
/** Only the cards, on nothing: the video has its own ground. */
const shoot = async (name: string, selector: string) => {
  await page.addStyleTag({ content: 'html, body, main { background: none !important; } #side { visibility: hidden; } .card { box-shadow: none !important; } :focus-visible { outline: none !important; } * { caret-color: transparent; }' });
  await page.locator(selector).screenshot({ path: `${out}/${name}.png`, omitBackground: true });
};

// The form, as someone fills it. Where each thing is goes to a file, for the pointer of the video.
await page.goto(home);
await page.waitForTimeout(800);
const form = '#new-room > .card';
const boxes: Record<string, number[]> = {};
const find = async (name: string, selector: string) => {
  const [card, target] = [await page.locator(form).boundingBox(), await page.locator(selector).first().boundingBox()];
  boxes[name] = [target!.x - card!.x, target!.y - card!.y, target!.width, target!.height].map(Math.round);
};
for (const id of ['chatgpt', 'gemini', 'claude', 'deepseek', 'mistral', 'grok']) await page.locator(`#chatbots [value=${id}]`).setChecked(id === 'chatgpt' || id === 'gemini');
await page.selectOption('[name=evaluator]', 'gemini');
await shoot('form-empty', form);
await page.fill('[name=question]', QUESTION);
await shoot('form-asked', form);
await page.check('#chatbots [value=claude]');
await shoot('form-claude', form);
await page.check('[name=terms]');
await shoot('form-ready', form);
for (const [name, selector] of [['card', form], ['question', '[name=question]'], ['compare', '.tools .compare'], ['claude', '#chatbots [value=claude]'], ['terms', '[name=terms]'], ['start', '#new-room .end button']] as const) await find(name, selector);

const show = async (name: string, room: Room, selector = '#steps') => {
  // Written once the page is open, so that Roomtalk does not go on with a room that is not real.
  await page.goto(home);
  await page.evaluate(async (one) => { await chrome.storage.local.clear(); await chrome.storage.local.set({ [`room:${one.id}`]: one }); }, room);
  await page.goto(`${home}#room-${room.id}`);
  await page.waitForTimeout(1000);
  await shoot(name, selector);
};
// One room and its past. The letters of the answers are drawn by lot, and the board needs always the same.
let done = compared();
while (done.steps.at(-1)!.authors!.join() !== 'chatgpt,gemini,claude') done = compared();
for (const answers of [0, 1, 2, 3]) await show(`compare-${answers}`, comparing(done, answers));
await show('compare-done', done);
const talk = discussed();
for (const messages of [1, 2, 3]) await show(`discuss-${messages}`, discussing(talk, messages));
await show('discuss-done', talk);
// Wider, for the whole map of the steps.
await page.setViewportSize({ width: 1560, height: 1500 });
await show('research', researched(), '#map-box');
await page.locator('#tabs > *').last().click();
for (const [name, part] of [['report', 'How long it takes'], ['sources', 'References']] as const) {
  await page.locator('#topics button', { hasText: part }).first().click();
  await page.waitForTimeout(300);
  await shoot(name, '#steps');
}
writeFileSync(`${out}/boxes.json`, `${JSON.stringify(boxes, null, 2)}\n`);
await context.close();
