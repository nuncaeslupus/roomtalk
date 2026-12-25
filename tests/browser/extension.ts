import { chromium, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Room, RoomRequest } from '../../src/core/room.ts';

export async function launch(folder: string, chatPage: string): Promise<{ context: BrowserContext; home: Page }> {
  const extension = resolve(folder);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'roomtalk-')), {
    channel: 'chromium',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  await context.route(/^https:\/\/(chatgpt|gemini\.google)\.com\//, (route) =>
    route.fulfill({ contentType: 'text/html', body: chatPage }),
  );
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const home = await context.newPage();
  await home.goto(`chrome-extension://${new URL(worker.url()).host}/page.html`);
  return { context, home };
}

/** A pretend chat that keeps its messages when reloaded. `answer` is the body of a function of the question. */
export const chatPage = (answer: string): string => `<!doctype html><title>Pretend chat</title>
<body data-state="ready"><div id="log"></div><textarea></textarea><button>Send</button>
<script>
const log = document.getElementById('log'), box = document.querySelector('textarea');
const answerTo = (question, turn, room) => { ${answer} };
const add = (role, text) => { const p = document.createElement('div'); p.dataset.role = role; p.textContent = text; log.append(p); return p; };
for (const [role, text] of JSON.parse(sessionStorage.log ?? '[]')) add(role, text);
const keep = () => { sessionStorage.log = JSON.stringify([...log.children].map((p) => [p.dataset.role, p.textContent])); };
document.querySelector('button').onclick = () => {
  const question = box.value; box.value = '';
  const [, room, turn] = question.match(/RT-(\\w{4})-(\\d+)-/);
  if (location.pathname.indexOf('/c/') < 0) history.pushState(null, '', '/c/' + Math.random().toString(36).slice(2));
  add('user', question); keep();
  const parts = answerTo(question, Number(turn), room).split(/(?<=\\s)/);
  const p = add('assistant', '');
  document.body.dataset.state = 'writing';
  const timer = setInterval(() => {
    p.textContent += parts.shift() ?? '';
    if (!parts.length) { clearInterval(timer); keep(); document.body.dataset.state = 'ready'; }
  }, 100);
};
</script>`;

export const REQUEST: RoomRequest = { question: 'Which fruit is best?', language: 'en', chatbots: ['chatgpt', 'gemini'] };

export const order = (home: Page, message: object): Promise<unknown> =>
  home.evaluate((sent) => chrome.runtime.sendMessage(sent), message);

export const start = (home: Page, request = REQUEST): Promise<unknown> =>
  order(home, { order: 'start', request, area: { left: 0, top: 0, width: 800, height: 600 }, rooms: 1 });

export const readRoom = (home: Page): Promise<Room> =>
  home.evaluate(async () => (await chrome.storage.local.get('room')).room as Room);

export async function waitForStatus(home: Page, status: Room['status'], timeout = 80_000): Promise<Room> {
  for (const end = Date.now() + timeout; ; await home.waitForTimeout(200)) {
    const room = await readRoom(home).catch(() => undefined);
    if (room?.status === status) return room;
    if (Date.now() > end) throw new Error(`still not ${status}: ${JSON.stringify(room)}`);
  }
}

/** Every message that the pretend chats received, in all windows. */
export async function sentMessages(context: BrowserContext): Promise<string[]> {
  const chats = context.pages().filter((page) => page.url().startsWith('https://'));
  return (await Promise.all(chats.map((page) => page.locator('[data-role="user"]').allTextContents()))).flat();
}
