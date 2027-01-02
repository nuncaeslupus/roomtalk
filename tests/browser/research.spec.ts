import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Room, Step } from '../../src/core/room.ts';
import { chatPage, launch, readRoom, sentMessages, start, waitForStatus } from './extension.ts';
import { research } from './research-page.ts';

test('test_research_asks_stops_talks_and_goes_on', async () => {
  test.setTimeout(150_000);
  const { context, home, chats } = await launch('dist-pretend', chatPage(research()));
  await home.locator('[name=tool][value=research]').check({ force: true });
  await expect(home.locator('[name=judging]')).toBeHidden();
  await home.locator('[name=lead]').selectOption('gemini');
  await expect(home.locator('#lead-hint')).toBeVisible();
  await home.locator('[name=topics]').selectOption('1');
  await expect(home.locator('[name=asks-first]')).toBeChecked();
  await home.locator('[name=question]').fill('Which fruit is best?');
  await home.locator('[name=terms]').check();
  await home.locator('.end button').click();

  // The lead asks before it starts.
  await waitForStatus(home, 'paused');
  await expect(home.locator('#talk-log')).toContainText('Fresh or dried?');
  await expect(home.locator('#pause')).toContainText('Gemini has questions');
  await home.locator('#talk-text').fill('Fresh.');
  await home.locator('#goes-on').uncheck();
  await home.locator('#talk-go').click();

  // It stops after the plan, because the switch changed.
  await expect(home.locator('#map')).toContainText('Apples', { timeout: 30_000 });
  await home.locator('#contents button', { hasText: 'Answers' }).click();
  await expect(home.locator('#topics')).toContainText('Apples', { timeout: 30_000 });
  await waitForStatus(home, 'paused');
  // The words of the plan are there, and it says who has to act.
  await home.locator('#topics button', { hasText: 'Apples' }).click();
  await expect(home.locator('#steps')).toContainText('Are apples good?');
  // What scrolls ends above the line to write, open or not, and both have the same width.
  for (let times = 0; times < 2; times++) {
    const [page, room, talk] = await home.evaluate(() => ['main', '#current', '#talk'].map((one) => document.querySelector(one)!.getBoundingClientRect().toJSON() as DOMRect));
    expect(page!.bottom).toBeLessThanOrEqual(talk!.top);
    expect([talk!.left, talk!.right]).toEqual([room!.left, room!.right]);
    await home.locator('#talk-open').click();
  }
  // What is to come has its place already.
  await expect(home.locator('#steps .pending')).toHaveCount(4);
  await home.locator('#talk-go').click();
  await expect(home.locator('#report-about')).toContainText('Version 1.1', { timeout: 60_000 });
  await waitForStatus(home, 'paused');
  await expect(home.locator('#talk-log')).toContainText('Fruit 1 is fine.');

  // Each topic can be read, and the report too.
  await home.locator('#contents button', { hasText: 'Progress' }).click();
  // The title of a stage opens and closes it there; the link goes to its answers.
  const apples = home.locator('#map .stage', { hasText: 'Apples' });
  await expect(apples.locator('.branch')).toHaveCount(0);
  await apples.locator('.stage-title').click();
  await expect(apples.locator('.branch')).toHaveCount(1);
  await apples.locator('.stage-title').click();
  await expect(apples.locator('.branch')).toHaveCount(0);
  await apples.locator('.stage-line .link').click();
  await expect(home.locator('#steps .answer.folded')).toHaveCount(4);
  await home.locator('#steps .answer h2').first().click();
  await expect(home.locator('#steps .answer.folded')).toHaveCount(3);
  // The way back opens the topic in the map, which says the same: it is done, and the conclusions are left.
  await home.locator('#topics button', { hasText: 'See in Progress' }).click();
  await expect(apples.locator('.branch')).toHaveCount(1);
  await expect(apples).toBeInViewport();
  await expect(home.locator('#map .stage.is-done')).toHaveCount(2);
  await expect(home.locator('#map .stage.is-left:not(.proposed)')).toHaveCount(1);
  await home.locator('#map-all').click();
  await expect(home.locator('#map .task')).toHaveCount(7);
  // Questions to plan; and the brief to two, and these to the review.
  await expect(home.locator('#map .wire')).toHaveCount(5);
  // A step opens its answer.
  await home.locator('#map .task', { hasText: 'Compares and decides' }).click();
  await expect(home.locator('#steps [data-task="review-gemini"]')).not.toHaveClass(/folded/);
  await home.locator('#contents button', { hasText: 'Report' }).click();
  await home.locator('.report a[href="#q-001"]').click();
  await expect(home.locator('#topics [aria-current]')).toHaveText('1. Apples');
  await expect(home.locator('.report')).toContainText('Long answer 1');

  // The user writes in the chat of the lead, and then here.
  await expect.poll(() => context.pages().filter((page) => page.url().startsWith('https:')).length).toBe(0);
  const lead = await context.newPage();
  await lead.goto(`https://gemini.google.com/c/${(await readRoom(home)).steps.at(-1)!.chatId}`);
  await lead.locator('textarea').fill('Remember dates');
  await lead.locator('button').click();
  await expect(lead.locator('[data-role=assistant]').last()).toHaveText('Direct reply.');
  await home.locator('#talk-text').fill('And figs?');
  await home.locator('#talk-text').press('Enter');
  await expect(home.locator('#talk-log')).toContainText('Figs are sweeter.', { timeout: 30_000 });
  await expect(home.locator('#talk-log')).toContainText('Remember dates');
  await waitForStatus(home, 'paused');
  await home.locator('#talk-open').click();
  await home.locator('#goes-on').check();
  await home.locator('#talk-go').click();
  const room = await waitForStatus(home, 'done');
  expect(room.steps.map((step) => `${step.chatbot} ${step.chat} ${step.part}`)).toEqual([
    'gemini plan intake', 'gemini plan plan', 'gemini Q-001-lead brief', 'gemini Q-001-lead study', 'chatgpt Q-001-chatgpt opinion', 'gemini Q-001-lead review',
    'gemini Q-001-lead chat', 'gemini Q-001-lead direct', 'gemini end-8 synthesis',
  ]);
  expect(chats.size).toBe(4);
  await lead.close();
  await expect.poll(() => context.pages().filter((page) => page.url().startsWith('https:')).length).toBe(0);
  await expect(home.locator('#room-question')).toHaveText('The best fruit');

  // A click in the list at the side opens the part, and the list stays where it was.
  const size = home.viewportSize()!;
  await home.setViewportSize({ width: 1280, height: 480 });
  await home.locator('#contents button', { hasText: 'report' }).click();
  const list = home.locator('#topics');
  const end = await list.evaluate((box) => (box.scrollTop = box.scrollHeight, box.scrollTop));
  expect(end).toBeGreaterThan(100);
  for (const line of [list.locator('button').last(), list.locator('button').nth(-3)]) {
    await line.click();
    await expect(line).toHaveAttribute('aria-current', 'true');
    expect(await list.evaluate((box) => box.scrollTop)).toBe(end);
  }
  // A link in the text opens a part whose line is out of sight: the list shows it.
  await list.locator('button').first().click();
  await list.evaluate((box) => { box.scrollTop = box.scrollHeight; });
  await home.locator('.report a[href="#q-001"]').first().click();
  await expect(list.locator('[aria-current]')).toBeInViewport();
  await home.setViewportSize(size);

  await home.locator('#file summary').click();
  const download = home.waitForEvent('download');
  await home.locator('[data-format=html]').click();
  const report = await (await download).path();
  expect((await download).suggestedFilename()).toBe('the-best-fruit_v1.3.html');
  expect(readFileSync(report, 'utf8')).toContain('Remember dates');
  await expect(home.locator('#about-arsenal a')).toHaveAttribute('href', 'https://github.com/nuncaeslupus/claude-arsenal');
  await context.close();
});

test('test_research_finished_answers_questions_and_takes_more_topics', async () => {
  test.setTimeout(120_000);
  const { context, home } = await launch('dist-pretend', chatPage(research()));
  await start(home, { tool: 'research', rounds: 1, chatbots: ['gemini', 'chatgpt'] });
  await waitForStatus(home, 'done');
  await home.locator('#room-list a').click();
  // A question after the end leaves it finished, and what is left can be researched.
  await home.locator('#talk-text').fill('And now?');
  await home.locator('#talk-send').click();
  await waitForStatus(home, 'running');
  await waitForStatus(home, 'done');
  await expect(home.locator('#talk-log')).toContainText('Figs are sweeter.');
  // The lead proposed more topics than the maximum: the user keeps one, and the other leaves the list.
  await home.locator('#contents button', { hasText: 'Progress' }).click();
  await expect(home.locator('#map .proposed')).toHaveCount(2);
  await expect(home.locator('#proposed-list input:checked')).toHaveCount(2);
  await home.locator('#proposed-list label', { hasText: 'Pears' }).locator('input').uncheck();
  await home.locator('#talk-go').click();
  await waitForStatus(home, 'running');
  await expect(home.locator('#map')).toContainText('Your directions');
  const more = await waitForStatus(home, 'done');
  expect(more.leftOut!.map(({ id }) => id)).toEqual(['Q-002']);
  expect(more.says![0]!.unread).toBe(false);
  expect(more.steps.slice(6).map((step) => step.part)).toEqual(['chat', 'direct', 'brief', 'study', 'opinion', 'review', 'synthesis']);
  await context.close();
});

test('test_research_talk_starts_a_topic_and_the_others_can_be_left_out', async () => {
  test.setTimeout(150_000);
  const { context, home } = await launch('dist-pretend', chatPage(research("if (question.includes('(This is the user')) return 'It starts now.\\n\\n## RT-GO\\n- Q-002 Pears\\nRT-' + room + '-' + turn + '-done';")));
  await start(home, { tool: 'research', rounds: 1, chatbots: ['gemini', 'chatgpt'] });
  await waitForStatus(home, 'done');
  await home.locator('#room-list a').click();
  await home.locator('#talk-text').fill('Do Pears');
  await home.locator('#talk-send').click();
  await waitForStatus(home, 'running');
  const more = await waitForStatus(home, 'done', { timeout: 120_000 });
  expect(more.steps.slice(6).map((step) => step.part)).toEqual(['chat', 'direct', 'brief', 'study', 'opinion', 'review', 'synthesis']);
  expect(more.steps[6]!.answer).toBe('It starts now.');
  await expect(home.locator('#proposed')).toBeVisible();
  await home.locator('#proposed-none').click();
  await expect(home.locator('#proposed')).toBeHidden();
  await expect(home.locator('#more-topics')).toBeVisible();
  expect((await readRoom(home)).status).toBe('done');
  await context.close();
});

test('test_research_waits_for_a_limit_and_goes_on_by_itself', async () => {
  const limit = "if (question.includes('## RT-OPINIONS') && !localStorage.limited) { localStorage.limited = 1; return null; }";
  const { context, home, chats } = await launch('dist-pretend', chatPage(research(limit)));
  test.setTimeout(150_000);
  await start(home, { tool: 'research', rounds: 1, chatbots: ['gemini', 'chatgpt'] });
  const paused = await waitForStatus(home, 'paused', { timeout: 110_000 });
  expect(paused.pauseReason).toBe('limit');
  expect(paused.resumeAt! - Date.now()).toBeGreaterThan(2.9 * 3_600_000);
  await home.locator('#room-list a').click();
  await expect(home.locator('#pause-text')).toContainText('goes on by itself');
  // What the user says now waits for its turn.
  await home.locator('#talk-text').fill('And figs?');
  await home.locator('#talk-send').click();
  await expect(home.locator('#talk-wait')).toContainText('And figs?');
  await home.locator('#talk-edit').click();
  await expect(home.locator('#talk-wait')).toBeHidden();
  await home.locator('#talk-text').fill('And dates?');
  await home.locator('#talk-send').click();
  await expect(home.locator('#talk-wait')).toContainText('at the end of topic 1');
  // Three hours later.
  await home.evaluate(async (id) => {
    const room = (await chrome.storage.local.get(`room:${id}`))[`room:${id}`] as object;
    await chrome.storage.local.set({ [`room:${id}`]: { ...room, resumeAt: 1 } });
    await chrome.alarms.create('resume', { when: Date.now() });
  }, paused.id);
  const room = await waitForStatus(home, 'done');
  // This site forgets the format after the limit, so there are corrections. Then it went to the document, and the research did not stop for it.
  expect(room.steps.map((step) => step.part)).toEqual(['plan', 'brief', 'study', 'opinion', 'review', 'fix', 'fix', 'direct', 'synthesis']);
  expect(room.steps[7]!.sent).toContain('And dates?');
  expect(room.asks).toBe('');
  // The review was not sent twice: the chatbot was only asked for its answer.
  expect(sentMessages(chats).filter((text) => text.includes('## RT-OPINIONS'))).toHaveLength(1);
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
  await home.locator('#talk-go').click();
  const room = await waitForStatus(home, 'done', { id });
  expect(room.steps.filter((step) => step.answer)).toHaveLength(6);
  const kept = stopped.steps.filter((step) => step.answer !== null);
  expect(room.steps.slice(0, kept.length)).toEqual(kept);
  await context.close();
});

test('test_research_reads_again_a_page_that_showed_half_of_an_answer', async () => {
  test.setTimeout(150_000);
  // The page of the guest stops in the middle, and its chat has all of the answer: seen in Gemini on 2026-12-31.
  const page = chatPage(research()).replace('p.textContent += parts.splice(0, step).join(\'\');', `p.textContent += parts.splice(0, step).join('');
    if (location.host === 'chatgpt.com' && parts.length < 2) { p.textContent = 'An opi'; parts.length = 0; }`);
  const { context, home, chats } = await launch('dist-pretend', page);
  await start(home, { tool: 'research', rounds: 1, chatbots: ['gemini', 'chatgpt'] });
  const room = await waitForStatus(home, 'done', { timeout: 120_000 });
  const opinion = room.steps.find((step) => step.part === 'opinion')!;
  expect(opinion).toMatchObject({ answer: 'An opinion.', refreshed: 1, codeAskedAgain: false });
  expect(sentMessages(chats).filter((text) => text.includes(`-${opinion.turn}-done`))).toHaveLength(1);
  await context.close();
});

test('test_research_asks_again_in_a_new_chat_when_a_chatbot_refuses_and_closes_its_tab', async () => {
  test.setTimeout(170_000);
  // Seen in Gemini on 2026-12-31: a line without our code, for a long message.
  const page = chatPage(`if (location.host === 'chatgpt.com' && !/second/.test(document.cookie)) { document.cookie = 'second=1;path=/'; return 'I do not have access to that content.'; } ${research()}`)
    .replace('Brief about fruit.', `Brief about fruit. ${'It has to be fresh. '.repeat(90)}`);
  const { context, home, chats } = await launch('dist-pretend', page);
  await start(home, { tool: 'research', rounds: 1, chatbots: ['gemini', 'chatgpt'] });
  await expect.poll(async () => (await readRoom(home)).steps.find((step) => step.part === 'opinion')?.answer, { timeout: 150_000 }).toBe('An opinion.');
  const room = await readRoom(home);
  expect(room.steps.find((step) => step.part === 'opinion')).toMatchObject({ isSecondChat: true, codeAskedAgain: false });
  expect(sentMessages(chats).filter((text) => text.includes(`-${room.steps.find((step) => step.part === 'opinion')!.turn}-done`))).toHaveLength(2);
  await expect.poll(() => context.pages().filter((tab) => tab.url().startsWith('https://chatgpt.com')).length).toBe(0);
  await context.close();
});

test('test_research_goes_on_without_an_opinion_that_is_blocked_twice', async () => {
  test.setTimeout(150_000);
  const page = chatPage(`if (location.host === 'chatgpt.com') return 'I can not open the sources.\\nRT-' + room + '-' + turn + '-blocked'; ${research()}`);
  const { context, home, chats } = await launch('dist-pretend', page);
  await start(home, { tool: 'research', rounds: 1, chatbots: ['gemini', 'chatgpt'] });
  const room = await waitForStatus(home, 'done', { timeout: 130_000 });
  expect(room.steps.find((step) => step.part === 'opinion')).toMatchObject({ code: 'blocked', isSecondChat: true });
  expect([...chats.keys()].filter((address) => address.startsWith('chatgpt.com'))).toHaveLength(2);
  // It says so at the end.
  await home.locator('#room-list a').click();
  await expect(home.locator('#pause-text')).toContainText('ChatGPT could not answer in topic 1');
  await context.close();
});

test('test_research_goes_on_without_an_opinion_whose_page_never_works', async () => {
  test.setTimeout(150_000);
  const page = chatPage(research()).replace('<script>', `<script>
    if (location.host === 'chatgpt.com') setInterval(() => { document.body.dataset.state = 'unknown'; }, 20);`);
  const { context, home } = await launch('dist-pretend', page);
  await start(home, { tool: 'research', rounds: 1, chatbots: ['gemini', 'chatgpt'] });
  await expect.poll(async () => (await readRoom(home)).steps.some((step) => step.part === 'opinion'), { timeout: 60_000 }).toBe(true);
  // As after all the tries, which take some minutes.
  await home.evaluate(async () => {
    const [[key, room]] = Object.entries(await chrome.storage.local.get(null)).filter(([name]) => name.startsWith('room:')) as [[string, Room]];
    await chrome.storage.local.set({ [key]: { ...room, steps: room.steps.map((step) => (step.part === 'opinion' ? { ...step, refreshed: 10 } : step)) } });
  });
  const room = await waitForStatus(home, 'done', { timeout: 130_000 });
  expect(room.pauses).toEqual([]);
  expect(room.steps.find((step) => step.part === 'opinion')).toMatchObject({ code: 'blocked', answer: '' });
  await home.locator('#room-list a').click();
  await expect(home.locator('#pause-text')).toContainText('ChatGPT could not answer in topic 1');
  await context.close();
});

for (const [name, notice, waits, code] of [
  ['waits_only_for_an_opinion_whose_limit_ends_soon', 'Has agotado tus mensajes por ahora. Habrá más mensajes el sábado a las 0:13 (en 22 minutos).', true, 'done'],
  ['waits_for_the_limit_of_an_opinion_only_once', 'Has agotado tus mensajes por ahora. Habrá más mensajes en 22 minutos.', true, 'blocked'],
  ['goes_on_without_an_opinion_whose_limit_ends_late', 'Has agotado tus mensajes por ahora. Habrá más mensajes dentro de 3 horas.', false, 'blocked'],
] as const) {
  test(`test_research_${name}`, async () => {
    test.setTimeout(220_000);
    const limit = `if (location.host === 'chatgpt.com' && !localStorage.limited) { localStorage.limited = '${waits && code === 'blocked' ? '' : 1}'; return null; }`;
    const page = chatPage(research(limit)).replace('You have reached your limit. Try again in 3 hours.', notice);
    const { context, home } = await launch('dist-pretend', page);
    // With a late end there is a second topic, which must not ask it again.
    await start(home, { tool: 'research', rounds: waits ? 1 : 2, chatbots: ['gemini', 'chatgpt', 'claude'] });
    await home.locator('#room-list a').click();
    const opinion = async (chatbot: string): Promise<Step | undefined> => (await readRoom(home)).steps.find((step) => step.part === 'opinion' && step.chatbot === chatbot);
    if (waits) {
      await expect.poll(async () => (await opinion('chatgpt'))?.limitedUntil ?? 0, { timeout: 130_000 }).toBeGreaterThan(Date.now() + 20 * 60_000);
      // The other one was not stopped.
      await expect.poll(async () => (await opinion('claude'))?.code, { timeout: 30_000 }).toBe('done');
      await expect.poll(async () => (await readRoom(home)).status).toBe('waiting');
      await expect(home.locator('#now-text')).toContainText('usage limit of ChatGPT');
      // 23 minutes later.
      await home.evaluate(async () => {
        const [[key, room]] = Object.entries(await chrome.storage.local.get(null)).filter(([item]) => item.startsWith('room:')) as [[string, Room]];
        await chrome.storage.local.set({ [key]: { ...room, steps: room.steps.map((step) => (step.limitedUntil ? { ...step, limitedUntil: 1 } : step)) } });
        await chrome.alarms.create('wake', { when: Date.now(), periodInMinutes: 0.5 });
      });
    }
    const room = await waitForStatus(home, 'done', { timeout: 150_000 });
    expect(room.pauses).toEqual([]);
    expect(room.steps.filter((step) => step.part === 'opinion').map((step) => [step.chatbot, step.code])).toEqual(Array.from({ length: waits ? 1 : 2 }, () => [['chatgpt', code], ['claude', 'done']]).flat());
    if (code === 'blocked') await expect(home.locator('#pause-text')).toContainText('ChatGPT could not answer in topic 1');
    // The words of the site are kept, to copy them.
    await home.locator('#notices summary').click();
    await expect(home.locator('#notices-list li')).toHaveText([new RegExp(`^ChatGPT${notice.replace(/[.()]/g, '\\$&')}Copy$`)]);
    await context.close();
  });
}

test('test_research_without_a_maximum_takes_a_topic_of_the_user', async () => {
  test.setTimeout(150_000);
  const { context, home } = await launch('dist-pretend', chatPage(research()));
  await start(home, { tool: 'research', rounds: 1, stopsEach: true });
  await waitForStatus(home, 'paused');
  await home.locator('#room-list a').click();
  await home.locator('#contents button', { hasText: 'Answers' }).click();
  await home.locator('#add-topic').click();
  await home.locator('#new-topic-text').fill('Dates');
  await home.locator('#new-topic button').click();
  await expect(home.locator('#talk-wait')).toContainText('Add this topic to the research: Dates');
  await expect(home.locator('#most-topics')).toHaveValue('2');
  await home.locator('#most-topics').selectOption({ label: 'No maximum' });
  await expect.poll(async () => (await readRoom(home)).limits.rounds).toBe(999);
  await home.locator('#talk-go').click();
  await expect.poll(async () => (await readRoom(home)).steps.map((step) => step.part)[1]).toBe('direct');
  expect((await readRoom(home)).steps[1]!.sent).toContain('Dates');
  await context.close();
});
