import { chromium, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Room, RoomRequest } from '../../src/core/room.ts';

/** What the pretend sites remember, as real ones do when the browser closes: address of the chat, messages. */
export type Chats = Map<string, [role: string, text: string][]>;

export async function launch(
  folder: string, chatPage: string, { chats = new Map() as Chats, profile = mkdtempSync(join(tmpdir(), 'roomtalk-')), language = 'en-US' } = {},
): Promise<{ context: BrowserContext; home: Page; chats: Chats; profile: string }> {
  const extension = resolve(folder);
  const context = await chromium.launchPersistentContext(profile, {
    // Edge takes the same extension: `BROWSER_BIN=/usr/bin/microsoft-edge pnpm test:browser`.
    ...(process.env.BROWSER_BIN ? { executablePath: process.env.BROWSER_BIN } : { channel: 'chromium' }),
    // The language of the browser, and the one that its pages see.
    env: { ...process.env, LANGUAGE: language.replace('-', '_') } as Record<string, string>,
    locale: language,
    // Hidden tabs ask for their first page before Playwright can answer: nothing may reach the real sites.
    args: ['--proxy-server=http://127.0.0.1:9', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  await context.route(/^https:\/\/(chatgpt\.com|gemini\.google\.com|claude\.ai|chat\.deepseek\.com|chat\.mistral\.ai|grok\.com)\//, async (route) => {
    const request = route.request();
    const { host, pathname } = new URL(request.url());
    if (request.method() === 'POST') {
      const { path, messages } = request.postDataJSON() as { path: string; messages: [string, string][] };
      chats.set(host + path, [...(chats.get(host + path) ?? []), ...messages]);
      return route.fulfill({ body: '' });
    }
    // Each site has its own addresses for a chat; here all of them are /c/.
    const known = /^\/(?:app|chat|work|a\/chat\/s)\/(\w+)$/.exec(pathname)?.[1];
    if (known) return route.fulfill({ status: 302, headers: { Location: `/c/${known}` } });
    // Like the real sites: a chat that they do not know becomes a new one.
    if (pathname.startsWith('/c/') && !chats.has(host + pathname)) return route.fulfill({ status: 302, headers: { Location: '/' } });
    const log = JSON.stringify(chats.get(host + pathname) ?? []).replaceAll('<', '\\u003c');
    return route.fulfill({ contentType: 'text/html', body: chatPage.replace('/*log*/[]', () => log) });
  });
  // A tab opened hidden asks for its page before Playwright can answer for the site, and fails: load it again.
  const again = setInterval(() => {
    for (const tab of context.pages()) if (tab.url().startsWith('chrome-error:')) void tab.reload().catch(() => {});
  }, 500);
  context.on('close', () => clearInterval(again));
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const home = await context.newPage();
  await home.goto(`chrome-extension://${new URL(worker.url()).host}/page.html`);
  return { context, home, chats, profile };
}

/** A pretend chat. `answer` is the body of a function of the question; its result is written little by little.
 * With `null` the site shows that its limit was reached.
 * With `savesLate` the site keeps a chat only once it is answered, as Gemini does. */
export const chatPage = (answer: string, { savesLate = false } = {}): string => `<!doctype html><meta charset="utf-8"><title>Pretend chat</title>
<body data-state="ready"><div id="log"></div><textarea></textarea><button>Send</button>
<script>
const log = document.getElementById('log'), box = document.querySelector('textarea');
const answerTo = (question, turn, room) => { ${answer} };
const add = (role, text) => { const p = document.createElement('div'); p.dataset.role = role; p.textContent = text; log.append(p); return p; };
for (const [role, text] of /*log*/[]) add(role, text);
document.querySelector('button').onclick = () => {
  const question = box.value; box.value = '';
  const [, room, turn] = question.match(/RT-(\\w{4})-(\\d+)-/) ?? [];
  if (location.pathname.indexOf('/c/') < 0) history.pushState(null, '', '/c/' + Math.random().toString(36).slice(2));
  // The user can also write here.
  const answer = room ? answerTo(question, Number(turn), room) : 'Direct reply.';
  // Without an answer: the site says that the limit was reached.
  if (answer === null) {
    fetch('/log', { method: 'POST', keepalive: true, body: JSON.stringify({ path: location.pathname, messages: [['user', question]] }) });
    add('user', question);
    const notice = document.createElement('p'); notice.textContent = 'You have reached your limit. Try again in 3 hours.'; document.body.append(notice);
    return;
  }
  const save = () => fetch('/log', { method: 'POST', keepalive: true, body: JSON.stringify({ path: location.pathname, messages: [['user', question], ['assistant', answer]] }) });
  if (!${savesLate}) save();
  add('user', question);
  const parts = answer.split(/(?<=\\s)/), step = Math.ceil(parts.length / 25);
  const p = add('assistant', '');
  document.body.dataset.state = 'writing';
  const timer = setInterval(() => {
    p.textContent += parts.splice(0, step).join('');
    if (!parts.length) { clearInterval(timer); document.body.dataset.state = 'ready'; if (${savesLate}) save(); }
  }, 100);
};
</script>`;

export const GOOD = "return 'Apple number ' + turn + ' is best.\\nRT-' + room + '-' + turn + '-done';";

export const REQUEST: RoomRequest = {
  tool: 'conversation', question: 'Which fruit is best?', language: 'en', chatbots: ['chatgpt', 'gemini'], evaluator: null, rounds: 2,
};

export const order = (home: Page, message: object): Promise<unknown> =>
  home.evaluate((sent) => chrome.runtime.sendMessage(sent), message);

export const start = (home: Page, request: Partial<RoomRequest> = {}): Promise<string> =>
  order(home, { order: 'start', request: { ...REQUEST, ...request } }) as Promise<string>;

export const readRooms = (home: Page): Promise<Room[]> =>
  home.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    return Object.entries(all).filter(([key]) => key.startsWith('room:')).map(([, room]) => room as Room);
  });

/** Without an ID, the only room there is. */
export async function readRoom(home: Page, id?: string): Promise<Room> {
  const rooms = await readRooms(home);
  return (id ? rooms.find((room) => room.id === id) : rooms[0])!;
}

export async function waitForStatus(home: Page, status: Room['status'], { id, timeout = 80_000 }: { id?: string; timeout?: number } = {}): Promise<Room> {
  for (const end = Date.now() + timeout; ; await home.waitForTimeout(200)) {
    const room = await readRoom(home, id).catch(() => undefined);
    if (room?.status === status) return room;
    if (Date.now() > end) throw new Error(`still not ${status}: ${JSON.stringify(room)}`);
  }
}

/** Every message that the pretend sites received. */
export const sentMessages = (chats: Chats): string[] =>
  [...chats.values()].flat().filter(([role]) => role === 'user').map(([, text]) => text);

export const turnsOf = (messages: string[]): string[] => messages.map((text) => /RT-\w{4}-(\d+)-/.exec(text)![1]!).sort();
