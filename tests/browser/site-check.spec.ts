import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { launch } from './extension.ts';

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

test('test_site_check_records_the_site_without_private_text', async () => {
  const { context, home: page } = await launch('dist', chatPage(true));
  await page.locator('#show-settings').click();
  await page.locator('#check > summary').click();
  await page.locator('#check-site').selectOption('claude');
  await page.locator('#start').click();
  await expect(page.locator('#result')).toBeVisible({ timeout: 80_000 });

  const waiting = page.waitForEvent('download');
  await page.locator('#download').click();
  const text = readFileSync(await (await waiting).path(), 'utf8');
  const report = JSON.parse(text);

  expect(report.sites.map((site: { id: string; error: unknown }) => [site.id, site.error])).toEqual([['claude', null]]);
  for (const site of report.sites) {
    expect(Object.keys(site.pages)).toEqual(['before', 'typed', 'writing', 'finished']);
    expect(site.pages.writing).toContain('aria-busy="true"');
    expect(site.pages.finished).toContain('RT-test-1-done');
    expect(site.sendButton).toBe('button[data-testid="send-button"]');
  }
  // Its tabs stay behind and close at the end.
  expect(context.pages().filter((item) => item.url().startsWith('https:'))).toHaveLength(0);
  expect(text.toLowerCase()).not.toContain('secret');
  await context.close();
});

test('test_site_check_without_send_button_asks_the_user', async () => {
  const { context, home: page } = await launch('dist', chatPage(false));
  await page.locator('#show-settings').click();
  await page.locator('#check > summary').click();
  await page.locator('#start').click();
  await expect(page.locator('#progress .byHand')).toBeVisible({ timeout: 30_000 });
  const chat = context.pages().find((item) => item.url().startsWith('https://chatgpt.com'))!;
  await chat.evaluate('byHand()');
  await expect(page.locator('#progress .answering')).toBeVisible({ timeout: 10_000 });
  await context.close();
});
