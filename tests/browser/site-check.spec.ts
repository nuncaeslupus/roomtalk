import { chromium, expect, test, type BrowserContext } from '@playwright/test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** A pretend chatbot: a box, a send button and an answer that grows for a few seconds. */
const chatPage = (canSend: boolean): string => `<!doctype html><title>Secret title</title>
<nav><a href="/c/123456789012">Secret old chat</a></nav>
<main><div id="log"></div><div id="prompt-textarea" contenteditable="true"></div>
${canSend ? '<button data-testid="send-button">Send</button>' : ''}</main>
<script>
const box = document.getElementById('prompt-textarea'), log = document.getElementById('log');
const add = (role, text) => { const p = document.createElement('div'); p.dataset.messageAuthorRole = role; p.textContent = text; log.append(p); return p; };
function send() {
  const question = box.textContent; if (!question) return; box.textContent = '';
  add('user', question);
  const answer = add('assistant', ''); answer.setAttribute('aria-busy', 'true');
  let n = 0;
  const timer = setInterval(() => {
    answer.append(' apple secret word number');
    if (++n === 8) { clearInterval(timer); answer.append(' ' + question.match(/RT-test-\\d-done/)[0]); answer.removeAttribute('aria-busy'); }
  }, 250);
}
window.byHand = send;
document.querySelector('button')?.addEventListener('click', send);
</script>`;

async function launch(canSend = true): Promise<{ context: BrowserContext; home: string }> {
  const extension = resolve('dist');
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'roomtalk-')), {
    channel: 'chromium',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  await context.route(/^https:\/\/(chatgpt|gemini\.google)\.com\//, (route) =>
    route.fulfill({ contentType: 'text/html', body: chatPage(canSend) }),
  );
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  return { context, home: `chrome-extension://${new URL(worker.url()).host}/page.html` };
}

test('test_site_check_records_both_sites_without_private_text', async () => {
  const { context, home } = await launch();
  const page = await context.newPage();
  await page.goto(home);
  await page.locator('#start').click();
  await expect(page.locator('#result')).toBeVisible({ timeout: 80_000 });

  const waiting = page.waitForEvent('download');
  await page.locator('#download').click();
  const text = readFileSync(await (await waiting).path(), 'utf8');
  const report = JSON.parse(text);

  expect(report.sites.map((site: { id: string; error: unknown }) => [site.id, site.error])).toEqual([['chatgpt', null], ['gemini', null]]);
  for (const site of report.sites) {
    expect(Object.keys(site.pages)).toEqual(['before', 'typed', 'writing', 'finished1', 'finished2']);
    expect(site.pages.writing).toContain('aria-busy="true"');
    expect(site.pages.finished2).toContain('RT-test-2-done');
    expect(site.sendButton).toBe('[data-testid="send-button"]');
  }
  expect(text.toLowerCase()).not.toContain('secret');
  await context.close();
});

test('test_site_check_without_send_button_asks_the_user', async () => {
  const { context, home } = await launch(false);
  const page = await context.newPage();
  await page.goto(home);
  await page.locator('#start').click();
  await expect(page.locator('#progress .byHand')).toBeVisible({ timeout: 30_000 });
  const chat = context.pages().find((item) => item.url().startsWith('https://chatgpt.com'))!;
  await chat.evaluate('byHand()');
  await expect(page.locator('#progress .answering')).toBeVisible({ timeout: 10_000 });
  await context.close();
});
