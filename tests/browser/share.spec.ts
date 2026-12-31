import { expect, test } from '@playwright/test';
import { chatPage, GOOD, launch, start, waitForStatus } from './extension.ts';

test('test_share_makes_nothing_public_before_the_user_says_yes', async () => {
  test.setTimeout(70_000);
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  await start(home);
  await waitForStatus(home, 'done');
  await home.locator('#room-list a').first().click();

  // Without a storage, access comes first.
  await home.locator('#share').click();
  await expect(home.locator('#share-connect')).toBeVisible();
  await home.locator('#share-close').click();

  const writes: string[] = [];
  let isPublic = false;
  let isMade = false;
  await home.route('https://www.googleapis.com/**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ headers });
    if (request.method() !== 'GET') writes.push(`${request.method()} ${pathname}`);
    if (request.method() === 'DELETE') isPublic = false;
    else if (pathname.endsWith('/permissions')) isPublic = true;
    else if (request.method() === 'POST') isMade = true;
    const document = { id: 'pear', appProperties: { answers: '4' }, permissions: isPublic ? [{ id: 'anyoneWithLink', type: 'anyone' }] : [] };
    return route.fulfill({ headers, json: request.method() === 'GET' ? { files: isMade ? [document] : [] } : { id: 'pear' } });
  });
  await home.evaluate(async () => {
    await chrome.storage.session.set({ driveToken: { value: 'pretend', expires: Date.now() + 3_600_000 } });
    await chrome.storage.local.set({ drive: { folder: 'chosen', chosen: true, account: null } });
  });

  await home.locator('#share').click();
  await expect(home.locator('#share-yes')).toBeVisible();
  if (process.env.PICTURES) await home.screenshot({ path: `${process.env.PICTURES}/share-warning.png` });
  expect(writes).toEqual([]);
  await home.locator('#share-yes').click();
  await expect(home.locator('#share-address')).toHaveValue('https://docs.google.com/document/d/pear/view');
  await expect(home.locator('#share-yes')).toBeHidden();
  if (process.env.PICTURES) await home.screenshot({ path: `${process.env.PICTURES}/share-link.png` });
  expect(isPublic).toBe(true);
  await home.locator('#share-close').click();

  // It says so again later, and can be undone.
  await home.locator('#share').click();
  await home.locator('#share-stop').click();
  await expect(home.locator('#share-address')).toBeHidden();
  await expect(home.locator('#share-yes')).toBeVisible();
  expect(isPublic).toBe(false);
  await context.close();
});
