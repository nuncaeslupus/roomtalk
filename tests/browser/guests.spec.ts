import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import type { Room, Step } from '../../src/core/room.ts';
import { BRIEF, goodAnswer, PLAN, playResearch, researchRoom, reviewOf, STUDY } from '../unit/research-room.ts';
import { chatPage, launch, readRoom, start, waitForStatus } from './extension.ts';

const asCode = (text: string): string => JSON.stringify(text).replaceAll('<', '\\u003c');
const review = reviewOf(1).replace(/Gemini-1: quality 4.*/, '**ChatGPT-1** — quality 1/5\n\n**Claude-1** — quality 4/5');
const page = (before = ''): string => chatPage(`${before}
  const text = question.includes('## RT-PROJECT') ? ${asCode(PLAN)}
    : question.includes('## RT-PREFLIGHT') ? ${asCode(BRIEF)}
    : question.includes('## RT-RESEARCH') ? ${asCode(STUDY)}
    : question.includes('## RT-OPINIONS') ? ${asCode(review)}
    : question.includes('## RT-SYNTHESIS') ? '## RT-SYNTHESIS\\nEat fruit (Q-001).' : 'An opinion.';
  return text + '\\nRT-' + room + '-' + turn + '-done';`);

/** For a person to look at: `SHOTS=folder pnpm test:browser guests`. */
const shoot = async (home: Page, name: string): Promise<void> => {
  if (!process.env.SHOTS) return;
  mkdirSync(process.env.SHOTS, { recursive: true });
  await home.setViewportSize({ width: 1500, height: 1500 });
  await home.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const guestsOf = async (home: Page): Promise<string[]> => (await readRoom(home)).steps.filter((step) => step.part === 'opinion').map((step) => `${step.chatbot} ${step.chat.slice(0, 5)} ${step.phase}`);

test('test_guest_that_works_is_removed_from_a_topic_and_then_from_the_research', async () => {
  test.setTimeout(170_000);
  // ChatGPT writes for more than a minute.
  const { context, home } = await launch('dist-pretend', page().replace('}, 100);', "}, location.host === 'chatgpt.com' ? 60_000 : 100);"));
  await start(home, { tool: 'research', rounds: 2, chatbots: ['gemini', 'chatgpt', 'claude'] });
  await home.locator('#room-list a').click();
  const chatgpt = home.locator('#map .stage.current .phase > *', { hasText: 'ChatGPT' });
  await expect(home.locator('#map .stage.current .phase > *', { hasText: 'Claude' }).locator('.is-done')).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => guestsOf(home)).toContain('chatgpt Q-001 sent');
  // The lead has no button.
  await expect(home.locator('#map .stage.current .remove')).toHaveCount(2);
  await shoot(home, 'working');
  await chatgpt.locator('.remove').click();
  await shoot(home, 'dialog');
  await home.locator('#remove-dialog button.quiet').click();
  expect(await guestsOf(home)).toContain('chatgpt Q-001 sent');
  await chatgpt.locator('.remove').click();
  await home.locator('#remove-topic').click();
  await expect.poll(() => guestsOf(home)).toEqual(['claude Q-001 answered']);
  await expect.poll(() => context.pages().filter((tab) => tab.url().startsWith('https://chatgpt.com')).length).toBe(0);

  // The next topic asks it again, and now it goes for good.
  await expect.poll(async () => (await guestsOf(home)).filter((guest) => guest.startsWith('chatgpt')), { timeout: 60_000 }).toHaveLength(1);
  await expect(chatgpt.locator('.remove')).toBeVisible();
  await chatgpt.locator('.remove').click();
  await home.locator('#remove-dialog [value=all]').click();
  await expect(home.locator('#map .is-out')).toHaveCount(1);
  await shoot(home, 'removed');
  const room = await waitForStatus(home, 'done');
  expect((await guestsOf(home)).map((guest) => guest.split(' ')[0])).toEqual(['claude', 'claude']);
  expect(new Set(room.steps.map(({ turn }) => turn)).size).toBe(room.steps.length);
  expect(room.lastTurn).toBeGreaterThan(0);
  await context.close();
});

/** In topic 3, ChatGPT met its limit. Its marks in the two before are low. */
function pausedRoom(): Room {
  const { room } = playResearch(researchRoom({ rounds: 3, chatbots: ['gemini', 'chatgpt', 'claude'] }), [], (now, part) => (part === 'review' ? review : goodAnswer(now, part)));
  const steps = room.steps.slice(0, 15).map((step): Step => (step.turn === 14 ? { ...step, phase: 'sent', answer: null, code: null, endedAt: null, problem: 'limit' } : step));
  return { ...room, steps, status: 'paused', pauseReason: 'limit', resumeAt: Date.now() + 3_600_000 };
}

test('test_guest_with_low_marks_is_proposed_and_removing_it_ends_its_pause', async () => {
  test.setTimeout(100_000);
  const { context, home } = await launch('dist-pretend', page());
  const seed = pausedRoom();
  await home.evaluate((room) => chrome.storage.local.set({ [`room:${room.id}`]: room }), seed);
  await home.locator('#room-list a').click();
  await expect(home.locator('#proposal')).toContainText('Gemini proposes to go on without ChatGPT. Its last two answers got 1/5 and 1/5.');
  await home.locator('#map-all').click();
  await expect(home.locator('#map .grade.is-low')).toHaveCount(2);
  await shoot(home, 'proposal');
  await home.locator('#proposal button').first().click();
  await expect(home.locator('#proposal')).toBeHidden();
  const room = await waitForStatus(home, 'done');
  expect(room.steps.slice(14).map(({ chatbot, part }) => `${chatbot} ${part}`)).toEqual(['gemini review', 'gemini synthesis']);
  await context.close();
});

test('test_guest_comes_back_from_the_map', async () => {
  test.setTimeout(120_000);
  const { context, home } = await launch('dist-pretend', page());
  await start(home, { tool: 'research', rounds: 1, stopsEach: true, chatbots: ['gemini', 'chatgpt'] });
  await home.locator('#room-list a').click();
  await waitForStatus(home, 'paused');
  await home.locator('#map .stage', { hasText: 'Apples' }).locator('.remove').click();
  await expect(home.locator('#remove-text')).toContainText('Gemini goes on alone');
  await home.locator('#remove-dialog [value=all]').click();
  await home.locator('#map .bring').click();
  await expect(home.locator('#map .is-out')).toHaveCount(0);
  await home.locator('#goes-on').check();
  await home.locator('#talk-go').click();
  await waitForStatus(home, 'done');
  expect(await guestsOf(home)).toEqual(['chatgpt Q-001 answered']);
  await context.close();
});
