import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import type { Room, RoomRequest } from '../../src/core/room.ts';
import { chatPage, GOOD, REQUEST } from './extension.ts';
import { ADDON_ID, hasFirefox, openFirefox, type Firefox } from './firefox.ts';
import { serveSites } from './sites.ts';

test.skip(!hasFirefox && !process.env.CI, 'needs Firefox and geckodriver');

/** With a box like those of ChatGPT or Claude. */
const PAGE = chatPage(GOOD)
  .replace('<textarea></textarea>', '<div contenteditable></div>')
  .replace("box = document.querySelector('textarea')", "box = Object.defineProperty(document.querySelector('[contenteditable]'), 'value', { get() { return this.innerText; }, set(text) { this.textContent = text; } })");

const startRoom = (firefox: Firefox, request: Partial<RoomRequest>): Promise<string> =>
  firefox.run("return chrome.runtime.sendMessage(JSON.parse(values[0]))", JSON.stringify({ order: 'start', request: { ...REQUEST, ...request } }));
const readRoom = async (firefox: Firefox): Promise<Room | undefined> => {
  const all = JSON.parse(await firefox.run<string>('return JSON.stringify(await chrome.storage.local.get(null))')) as Record<string, Room>;
  return Object.entries(all).find(([key]) => key.startsWith('room:'))?.[1];
};

test('test_firefox_room_ends_in_hidden_tabs', async () => {
  const sites = await serveSites(PAGE);
  // Firefox stops the background code after 30 quiet seconds; here much sooner, so that the room has to survive it.
  const firefox = await openFirefox(sites.port, { 'extensions.background.idle.timeout': 3_000 });
  try {
    await startRoom(firefox, { rounds: 1 });
    // Firefox must not unload them either.
    const tabs = (): Promise<string> => firefox.run('return JSON.stringify((await chrome.tabs.query({})).filter((tab) => tab.url?.startsWith("https:")).map((tab) => [tab.active, tab.autoDiscardable]))');
    await expect.poll(tabs, { timeout: 20_000 }).toBe('[[false,false],[false,false]]');
    await expect.poll(async () => (await readRoom(firefox))?.status, { timeout: 60_000 }).toBe('done');
    expect((await readRoom(firefox))!.steps.map(({ answer }) => answer)).toEqual(['Apple number 1 is best.', 'Apple number 2 is best.']);
  } finally {
    await firefox.close();
    sites.close();
  }
});

for (const goesBack of ['with a redirect', 'with a script']) {
  test(`test_firefox_connects_drive_when_google_goes_back_${goesBack.replaceAll(' ', '_')}`, async () => {
    const addresses = new Set<string>();
    const saved: string[] = [];
    const sites = await serveSites(chatPage(GOOD), (request, response) => {
      const url = new URL(request.url!, `https://${request.headers.host}`);
      if (url.host === 'accounts.google.com') {
        const back = url.searchParams.get('redirect_uri')!;
        addresses.add(back);
        const answer = `${back}#${new URLSearchParams({ state: url.searchParams.get('state')!, access_token: 'pretend', expires_in: '3600' })}`;
        if (goesBack === 'with a redirect') response.writeHead(302, { location: answer }).end();
        else response.setHeader('content-type', 'text/html').end(`<script>location.href = ${JSON.stringify(answer)}</script>`);
        return true;
      }
      if (url.host !== 'www.googleapis.com') return false;
      response.setHeader('access-control-allow-origin', '*').setHeader('access-control-allow-headers', 'authorization, content-type').setHeader('access-control-allow-methods', '*');
      let body = '';
      request.on('data', (part) => (body += part)).on('end', () => {
        if (request.method === 'POST') saved.push(body);
        const ids = Array.from({ length: Number(url.searchParams.get('count') ?? 0) }, () => crypto.randomUUID());
        response.setHeader('content-type', 'application/json').end(JSON.stringify({ ids, files: [], id: 'made', user: { emailAddress: 'secret@example.com' } }));
      });
      return true;
    });
    const firefox = await openFirefox(sites.port);
    try {
      await firefox.run("document.querySelector('#drive-connect').click()");
      const folder = (): Promise<unknown> => firefox.run('return (await chrome.storage.local.get("drive")).drive?.folder ?? null');
      await expect.poll(folder, { timeout: 20_000 }).toBeTruthy();
      expect([...addresses]).toEqual([`http://127.0.0.1/mozoauth2/${createHash('sha1').update(ADDON_ID).digest('hex')}`]);
      expect(saved.join()).toContain('Roomtalk');
    } finally {
      await firefox.close();
      sites.close();
    }
  });
}
