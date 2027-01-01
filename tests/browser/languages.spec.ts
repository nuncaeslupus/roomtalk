import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PAGE_LANGUAGES } from '../../src/shared/i18n.ts';
import { chatPage, launch, start, waitForStatus } from './extension.ts';
import { research } from './research-page.ts';

/** Texts that do not fit: cut, wider than their place, or in a button of three lines. Names of rooms are cut on purpose. */
const misfits = (home: Page): Promise<string[]> =>
  home.evaluate(() => {
    const found: string[] = [];
    for (const item of document.querySelectorAll<HTMLElement>('button, .button, legend, h1, h2, label, select, strong, span, small, p, a, li')) {
      if (!item.checkVisibility() || !item.textContent.trim() || item.closest('.unseen, #room-list, #map, pre')) continue;
      const box = item.getBoundingClientRect();
      const name = `${item.id || item.className || item.tagName} "${item.textContent.trim().slice(0, 40)}"`;
      if (box.right > document.documentElement.clientWidth + 1 || box.left < -1) found.push(`out of the page: ${name}`);
      if (item.scrollWidth > item.clientWidth + 1 && item.clientWidth && getComputedStyle(item).display !== 'inline') found.push(`too wide: ${name}`);
      // The text in the middle of a button sticks out on both sides, which the line above does not see.
      if (item.matches('button, .button')) {
        const text = document.createRange();
        text.selectNodeContents(item);
        const { left, right } = text.getBoundingClientRect();
        if (left < box.left - 1 || right > box.right + 1) found.push(`out of its button: ${name}`);
      }
      if (item.matches('button, .button') && box.height > 72) found.push(`too many lines: ${name}`);
    }
    return found;
  });

test('test_every_language_fits_in_the_page', async () => {
  test.setTimeout(180_000);
  const { context, home } = await launch('dist-pretend', chatPage(research()));
  await home.setViewportSize({ width: 1280, height: 900 });
  // The filters of the list show only with rooms of two kinds.
  for (const question of ['Which fruit is best?', 'Which tree is best?']) {
    const room = await start(home, { question, rounds: 1 });
    await waitForStatus(home, 'done', { id: room });
  }
  const id = await start(home, { tool: 'research', rounds: 1, chatbots: ['gemini', 'chatgpt'] });
  await waitForStatus(home, 'done', { id });
  await expect(home.locator('#kinds button')).toHaveCount(3);
  const problems: string[] = [];
  const title = new Set<string>();
  const picture = async (name: string): Promise<void> => {
    if (process.env.PICTURES) await home.screenshot({ path: `${process.env.PICTURES}/${name}.png` });
  };
  for (const language of PAGE_LANGUAGES) {
    await home.locator('#show-settings').click();
    await Promise.all([home.waitForEvent('load'), home.locator('#page-language').selectOption(language)]);
    await expect(home.locator('html')).toHaveAttribute('lang', language.replace('_', '-'));
    const look = async (place: string): Promise<void> => {
      problems.push(...(await misfits(home)).map((problem) => `${language}, ${place}, ${problem}`));
      await picture(`${language}-${place}`);
    };
    await expect(home.locator('#settings')).toBeVisible();
    await look('settings');
    await home.locator('#new').click();
    title.add(await home.locator('#new-room h1').innerText());
    for (const tool of ['compare', 'conversation', 'research']) {
      await home.locator(`label.${tool}`).click();
      await look(tool);
    }
    await home.locator('#room-list a').first().click();
    await home.locator('#file summary').click();
    // The third finished room asks for a rating.
    await expect(home.locator('#rate')).toBeVisible();
    await look('room');
    await home.locator('#file summary').click();
    for (const index of [1, 2]) {
      await home.locator('#tabs button').nth(index).click();
      await look(`tab-${index}`);
    }
  }
  expect(title.size).toBe(PAGE_LANGUAGES.length);
  expect(problems).toEqual([]);
  await context.close();
});

test('test_portuguese_of_portugal_from_the_browser_and_from_an_old_choice', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(''), { language: 'pt-PT' });
  const title = home.locator('#new span[data-i18n]');
  await expect(home.locator('html')).toHaveAttribute('lang', 'pt-PT');
  const text = await title.innerText();
  expect(text).toBe(JSON.parse(readFileSync('src/_locales/pt_PT/messages.json', 'utf8')).roomTitle.message);
  // Before the stores the choice was kept as `pt`.
  await home.evaluate(() => chrome.storage.local.set({ pageLanguage: 'pt' }));
  await home.reload();
  await expect(home.locator('html')).toHaveAttribute('lang', 'pt-PT');
  await expect(title).toHaveText(text);
  await home.locator('#show-settings').click();
  await expect(home.locator('#page-language')).toHaveValue('pt_PT');
  await context.close();
});
