import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { chatPage, GOOD, launch, readRoom, start, waitForStatus } from './extension.ts';

/** Puts a pretend Drive in the place of the network of the extension, with the access already given. */
async function connect(context: BrowserContext, answers: 'yes' | 'no'): Promise<void> {
  await context.serviceWorkers()[0]!.evaluate(async (works) => {
    const files: Record<string, string> = {};
    Object.assign(globalThis, {
      files,
      fetch: async (address: string, init: RequestInit = {}) => {
        if (!works) return new Response('{}', { status: 503 });
        const url = new URL(address);
        if (url.pathname.endsWith('/generateIds')) {
          return Response.json({ ids: Array.from({ length: Number(url.searchParams.get('count')) }, () => crypto.randomUUID()) });
        }
        const parts = String(init.body).split('\r\n');
        if (url.pathname.startsWith('/upload/')) files[(JSON.parse(parts[3]!) as { id: string }).id] = parts[7]!;
        return Response.json({});
      },
    });
    await chrome.storage.session.set({ driveToken: { value: 'pretend', expires: Date.now() + 3_600_000 } });
    await chrome.storage.local.set({ drive: { folder: 'chosen', chosen: true, account: null } });
  }, answers === 'yes');
}

const openRoom = async (home: Page): Promise<void> => home.locator('#room-list a').first().click();

test('test_text_is_removed_only_after_drive_confirms', async () => {
  test.setTimeout(70_000);
  const page = chatPage(GOOD);
  const { chats, profile, ...first } = await launch('dist-pretend', page);
  let { context, home } = first;
  await connect(context, 'no');
  await start(home);
  const { steps } = await waitForStatus(home, 'done');
  await openRoom(home);
  await expect(home.locator('#room-saved')).toHaveText('Not all is saved in Drive yet');
  await context.close();

  // The failed save keeps the text in the browser.
  ({ context, home } = await launch('dist-pretend', page, { chats, profile }));
  await expect(home.locator('#room-list a')).toHaveCount(1);
  expect((await readRoom(home)).steps).toEqual(steps);

  await connect(context, 'yes');
  await home.evaluate(() => chrome.storage.local.set({ drive: { folder: 'other', chosen: true, account: null } }));
  await openRoom(home);
  await expect(home.locator('#room-saved')).toHaveText('Saved in Drive');
  const files = await context.serviceWorkers()[0]!.evaluate(() => (globalThis as unknown as { files: Record<string, string> }).files);
  expect(Object.keys(files)).toHaveLength(4);
  await context.close();

  // Now that Drive has it, only the entry in the list stays here, and the room is read from there.
  ({ context, home } = await launch('dist-pretend', page, { chats, profile }));
  await expect.poll(async () => (await readRoom(home)).textAway).toBe(true);
  expect(JSON.stringify(await readRoom(home))).not.toContain('Apple');
  await home.evaluate(() => chrome.storage.session.set({ driveToken: { value: 'pretend', expires: Date.now() + 3_600_000 } }));
  await home.route('https://www.googleapis.com/**', (route) =>
    route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: files[new URL(route.request().url()).pathname.split('/').at(-1)!] ?? '' }));
  await openRoom(home);
  await expect(home.locator('#steps .answer')).toHaveCount(steps.length);
  await expect(home.locator('#steps')).toContainText('Apple number 1 is best.');
  await home.screenshot({ path: '/tmp/drive-room.png', fullPage: true });
  await home.locator('[data-i18n="tabDrive"]').first().click();
  await home.screenshot({ path: '/tmp/drive-tab.png', fullPage: true });
  await context.close();
});
