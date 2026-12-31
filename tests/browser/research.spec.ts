import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { chatPage, launch, readRoom, sentMessages, start, waitForStatus } from './extension.ts';

const PLAN = '## RT-TITLE\nThe best fruit\n## RT-PROJECT\n- Domain: fruit\n## RT-QUEUE\n| ID | Topic | Question |\n| --- | --- | --- |\n| new | Apples | Good? |\n| new | Pears | Good? |';
const BRIEF = '## RT-BRIEF\nStudy this fruit.\n## RT-RESEARCH\nOwn words.';
const REVIEW = '## RT-FINDING\nGood fruit.\n## RT-RULES\n- **VALIDATED SHOULD.** Eat it.\n## RT-NOTES\nNice notes.\n## RT-REFERENCES\n- A study\n## RT-QUEUE\nNone\n## RT-SUMMARY\nDone.';

/** Every message of a research says what it is for. */
const research = (before = ''): string => `${before}
  const text = question.includes('This first message only sets it up') ? ${JSON.stringify(PLAN)}
    : question.includes('## RT-HYPOTHESES') ? ${JSON.stringify(BRIEF)}
    : question.includes('## RT-FINDING') ? ${JSON.stringify(REVIEW)}
    : question.includes('## RT-SYNTHESIS') ? '## RT-SYNTHESIS\\nEat fruit.' : 'An opinion.';
  return text + '\\nRT-' + room + '-' + turn + '-done';`;

test('test_research_runs_from_start_to_document_without_clicks', async () => {
  const { context, home, chats } = await launch('dist-pretend', chatPage(research()));
  await home.locator('[name=tool][value=research]').check({ force: true });
  await expect(home.locator('[name=judging]')).toBeHidden();
  await home.locator('[name=lead]').selectOption('gemini');
  await home.locator('[name=topics]').selectOption('1');
  await home.locator('[name=question]').fill('Which fruit is best?');
  await home.locator('[name=terms]').check();
  await home.locator('.end button').click();
  const room = await waitForStatus(home, 'done');
  expect(room.steps.map((step) => `${step.chatbot} ${step.chat}`)).toEqual([
    'gemini plan', 'gemini Q-001-lead', 'chatgpt Q-001-chatgpt', 'gemini Q-001-lead', 'gemini end-1',
  ]);
  // The two messages of the lead about a topic are in one chat, and all the others have their own.
  expect(chats.size).toBe(4);
  expect(room.steps[1]!.chatId).toBe(room.steps[3]!.chatId);
  await expect.poll(() => context.pages().filter((page) => page.url().startsWith('https:')).length).toBe(0);

  await expect(home.locator('#room-question')).toHaveText('The best fruit');
  await expect(home.locator('#room-list a')).toContainText('The best fruit');
  await expect(home.locator('.document')).toContainText('Eat fruit.');
  await expect(home.locator('.topic')).toHaveCount(3);
  await expect(home.locator('.topic .answer.folded')).toHaveCount(5);
  await home.locator('#more summary').click();
  const download = home.waitForEvent('download');
  await home.locator('#file-page').click();
  const page = readFileSync(await (await download).path(), 'utf8');
  expect(page).toContain('Good fruit.');

  // The topic that was left can be researched later.
  await home.locator('#go-on').click();
  await waitForStatus(home, 'running');
  const more = await waitForStatus(home, 'done');
  expect(more.steps.slice(5).map((step) => step.chat)).toEqual(['Q-002-lead', 'Q-002-chatgpt', 'Q-002-lead', 'end-2']);
  await expect(home.locator('#go-on')).toBeHidden();
  await context.close();
});

test('test_research_waits_for_a_limit_and_goes_on_by_itself', async () => {
  const limit = "if (question.includes('## RT-FINDING') && !localStorage.limited) { localStorage.limited = 1; return null; }";
  const { context, home, chats } = await launch('dist-pretend', chatPage(research(limit)));
  test.setTimeout(150_000);
  await start(home, { tool: 'research', rounds: 1 });
  const paused = await waitForStatus(home, 'paused', { timeout: 110_000 });
  expect(paused.pauseReason).toBe('limit');
  expect(paused.resumeAt! - Date.now()).toBeGreaterThan(2.9 * 3_600_000);
  await home.locator('#room-list a').click();
  await expect(home.locator('#pause-text')).toContainText('goes on by itself');
  // Three hours later.
  await home.evaluate(async (id) => {
    const room = (await chrome.storage.local.get(`room:${id}`))[`room:${id}`] as object;
    await chrome.storage.local.set({ [`room:${id}`]: { ...room, resumeAt: 1 } });
    await chrome.alarms.create('resume', { when: Date.now() });
  }, paused.id);
  const room = await waitForStatus(home, 'done');
  expect(room.steps).toHaveLength(5);
  // The review was not sent twice: the chatbot was only asked for its answer.
  expect(sentMessages(chats).filter((text) => text.includes('## RT-FINDING'))).toHaveLength(1);
  expect(sentMessages(chats).filter((text) => text.includes('Please answer my last message'))).toHaveLength(1);
  await context.close();
});

test('test_research_stopped_goes_on_and_lets_a_short_room_go_first', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(research()));
  test.setTimeout(120_000);
  const id = await start(home, { tool: 'research', rounds: 1 });
  const quick = await start(home, { tool: 'compare', question: 'Quick one?', rounds: 1 });
  await waitForStatus(home, 'done', { id: quick });
  const middle = await readRoom(home, id);
  expect(['waiting', 'running']).toContain(middle.status);
  expect(middle.steps.length).toBeLessThan(5);
  await home.locator('#room-list a', { hasText: 'fruit' }).click();
  await home.locator('#stop').click();
  const stopped = await waitForStatus(home, 'stopped', { id });
  await home.locator('#go-on').click();
  const room = await waitForStatus(home, 'done', { id });
  expect(room.steps.filter((step) => step.answer)).toHaveLength(5);
  const kept = stopped.steps.filter((step) => step.answer !== null);
  expect(room.steps.slice(0, kept.length)).toEqual(kept);
  await context.close();
});
