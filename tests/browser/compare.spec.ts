import { expect, test, type Download } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { chatPage, GOOD, launch, readRooms, start, waitForStatus } from './extension.ts';

test('test_compare_runs_from_start_to_result_without_clicks', async () => {
  const { context, home } = await launch('dist-pretend', chatPage("return 'Answer B is best for fruit ' + turn + '.\\nRT-' + room + '-' + turn + '-done';").replace('<body', '<body data-mode="Fast"'));
  await home.locator('[name=question]').fill('Which fruit is best?');
  await home.locator('[name=evaluator]').selectOption('gemini');
  await home.locator('[name=terms]').check();
  await home.locator('#new-room button').click();
  await waitForStatus(home, 'done');
  // Its answers are in the room, so its tabs are closed.
  await expect.poll(() => context.pages().filter((page) => page.url().startsWith('https:')).length).toBe(0);
  await expect(home.locator('#room-list .done')).toHaveCount(1);
  await expect(home.locator('#current article a').first()).toHaveAttribute('href', /^https:\/\/(chatgpt|gemini\.google)\.com\/(c|app)\/\w+$/);

  await expect(home.locator('#steps article')).toHaveCount(3);
  await expect(home.locator('#steps article .mode')).toHaveText(['Fast', 'Fast', 'Fast']);
  // All at once: the page can draw them again between two questions.
  const boxes = await home.locator('#steps article').evaluateAll((all) => all.map((card) => card.getBoundingClientRect().toJSON() as DOMRect));
  expect(boxes[0]!.y).toBe(boxes[1]!.y);
  // The judge comes first.
  expect(boxes[2]!.y).toBeLessThan(boxes[1]!.y);
  const letters = await home.locator('#steps article:not(.yellow) h2 .hint:not(.mode)').allTextContents();
  expect(letters).toEqual([expect.stringMatching(/^Answer\sA \((ChatGPT|Gemini)\)$/), expect.stringMatching(/^Answer\sB \((ChatGPT|Gemini)\)$/)]);
  await expect(home.locator('#steps .yellow .authors li')).toHaveCount(2);
  // The judge wrote only a letter: here its balloon tells whose answer it is.
  const second = await home.locator('#steps article').nth(1).locator('h2 .letter').getAttribute('data-tip');
  const named = home.locator('#steps .yellow .text .letter');
  await expect(named).toHaveAttribute('data-tip', second!);
  await named.hover();
  await expect(home.locator('#tip')).toHaveText(second!);
  expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
  // Together they are as wide as the judge.
  expect(boxes[1]!.x + boxes[1]!.width).toBeCloseTo(boxes[2]!.x + boxes[2]!.width, 0);

  // Every format is in the menu with what it is good for, and nothing else moves when it opens.
  const menu = home.locator('#file summary');
  const place = await home.locator('#steps').boundingBox();
  const save = async (format: string): Promise<Download> => {
    await menu.click();
    const download = home.waitForEvent('download');
    await home.locator(`[data-format=${format}]`).click();
    await expect(home.locator('#formats')).toBeHidden();
    return download;
  };
  expect(readFileSync(await (await save('md')).path(), 'utf8')).toMatch(/^# Which fruit is best\?[\s\S]*## A\. \w+ · Fast/);
  expect((await save('json')).suggestedFilename()).toMatch(/\.json$/);
  await menu.click();
  expect(await home.locator('#steps').boundingBox()).toEqual(place);
  await expect(home.locator('#formats a')).toHaveAttribute('href', 'https://nuncaeslupus.github.io/nacho-viewer/');
  // All of the line is the button, also while the mouse is on its explanation.
  const about = (await home.locator('#about-html').boundingBox())!;
  const [x, y] = [about.x + 20, about.y + about.height / 2];
  for (const step of [0, 1, 2, 3]) {
    await home.mouse.move(x + step, y);
    await home.waitForTimeout(200);
    expect(await home.evaluate(([left, top]) => document.elementFromPoint(left!, top!)?.getAttribute('data-format'), [x + step, y])).toBe('html');
  }
  const page = home.waitForEvent('download');
  await home.mouse.click(x + 3, y);
  expect((await page).suggestedFilename()).toMatch(/\.html$/);
  await menu.click();
  await home.keyboard.press('Escape');
  await expect(home.locator('#formats')).toBeHidden();
  await menu.click();
  await home.locator('[data-format=pdf]').click();
  await expect(home.frameLocator('#print').locator('h1')).toHaveText('Which fruit is best?');
  await context.close();
});

test('test_list_searches_archives_and_deletes', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  for (const question of ['¿Qué limón es mejor?', 'Which pear is best?']) {
    const id = await start(home, { tool: 'compare', question, rounds: 1 });
    await waitForStatus(home, 'done', { id });
  }
  const rows = home.locator('#room-list a');
  await expect(rows).toHaveCount(2);
  await home.locator('#search').fill('mejor limon');
  await expect(rows).toHaveCount(1);

  await rows.click();
  await home.locator('#more summary').click();
  await home.locator('#archive').click();
  await home.locator('#more summary').click();
  await expect(home.locator('#restore')).toBeVisible();
  await home.locator('#new').click();
  // The question takes the focus: before that, the search could lose it while it is emptied.
  await expect(home.locator('[name=question]')).toBeFocused();
  await expect(rows).toHaveCount(0);
  await home.locator('#search').fill('');
  await expect(rows).toHaveCount(1);
  // With the archived ones, all of them.
  await home.locator('#show-archived').click();
  await expect(rows).toHaveCount(2);
  const archived = home.locator('.row.archived');
  await expect(archived).toHaveCount(1);
  await archived.hover();
  await archived.locator('.row-more').click();
  await expect(home.locator('#row-archive')).toBeHidden();
  await home.locator('#row-restore').click();
  await expect(archived).toHaveCount(0);
  await rows.first().hover();
  await home.locator('.row-more').first().click();
  await home.locator('#row-delete').click();
  await home.locator('#delete-dialog button.quiet').click();
  expect(await readRooms(home)).toHaveLength(2);

  await rows.first().click();
  await home.locator('#more summary').click();
  await home.locator('#delete').click();
  await home.locator('#delete-dialog button.quiet').click();
  expect(await readRooms(home)).toHaveLength(2);
  await home.locator('#more summary').click();
  await home.locator('#delete').click();
  await home.locator('#delete-dialog button[value=delete]').click();
  await expect.poll(async () => (await readRooms(home)).length).toBe(1);
  await expect(home.locator('#new-room')).toBeVisible();
  await context.close();
});

test('test_new_room_needs_two_chatbots_and_the_judge_is_optional', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  const question = home.locator('[name=question]');
  await expect(question).toBeFocused();
  await home.locator('.end button').click();
  await expect(home.locator('#question-problem')).toHaveText('Write your question first.');
  await question.fill('Which fruit is best?');
  await expect(home.locator('#question-problem')).toBeHidden();
  await question.press('Enter');
  await expect(home.locator('#form-problem')).toHaveText('Tick the box above first.');
  expect(await readRooms(home)).toHaveLength(0);
  await home.locator('[name=terms]').check();
  await home.locator('[name=chatbot][value=gemini]').uncheck();
  await question.press('Enter');
  await expect(home.locator('#form-problem')).not.toBeEmpty();
  expect(await readRooms(home)).toHaveLength(0);

  await home.locator('[name=chatbot][value=gemini]').check();
  await home.locator('[name=judging]').uncheck();
  await expect(home.locator('[name=evaluator]')).toBeDisabled();
  await question.press('Enter');
  await expect.poll(async () => (await readRooms(home)).map((room) => room.evaluator)).toEqual([null]);
  await home.locator('#new').click();
  await expect(home.locator('[name=terms]')).toBeHidden();
  // The notice stays when its box is gone, and says the truth about the limits.
  await expect(home.locator('#notice')).toContainText('not made to automate big jobs');
  await expect(home.locator('#notice-limits')).toContainText('messages in 24 hours');
  await home.locator('#show-settings').click();
  await home.locator('#skip-limits').check();
  await home.locator('#new').click();
  await expect(home.locator('#notice-limits')).toContainText('You turned off');
  await context.close();
});

test('test_paused_room_shows_what_to_do_and_opens_the_tab', async () => {
  const { context, home } = await launch('dist-pretend', chatPage("return 'No code here.'"));
  const id = await start(home, { tool: 'compare', rounds: 1 });
  await waitForStatus(home, 'paused', { id });
  await expect(home.locator('#room-list section').first().locator('a.paused')).toHaveCount(1);
  await home.locator('#room-list a').click();
  await expect(home.locator('#pause')).toBeVisible();
  await home.locator('#open-tab').click();
  await expect
    .poll(() => home.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true })).map((tab) => new URL(tab.url!).host)))
    .toEqual([expect.stringMatching(/chatgpt|gemini/)]);
  await context.close();
});

test('test_discussion_of_a_long_prompt_has_a_short_title_and_ends_with_a_conclusion', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  const prompt = `Study of fruit for a small shop.\n\n${'Look at the price and the season. '.repeat(20)}`;
  await home.locator('[name=question]').fill(prompt);
  await home.locator('.tools label', { hasText: 'Discuss' }).click();
  await home.locator('[name=rounds]').selectOption('1');
  await home.locator('[name=evaluator]').selectOption('gemini');
  await home.locator('[name=terms]').check();
  await home.locator('.end button').click();
  await waitForStatus(home, 'done');
  await expect(home.locator('#room-question')).toHaveText('Study of fruit for a small shop…');
  const height = async () => (await home.locator('#question-text').boundingBox())!.height;
  const folded = await height();
  await home.locator('#question-more').click();
  expect(await height()).toBeGreaterThan(folded);
  await home.locator('#question-more').click();
  expect(await height()).toBe(folded);
  await expect(home.locator('#steps article')).toHaveCount(3);
  await expect(home.locator('#steps .yellow h2')).toContainText('Conclusion by Gemini');
  await expect(home.locator('#steps .yellow')).toBeInViewport();
  await context.close();
});

test('test_answers_grow_in_the_room_and_fold', async () => {
  const { context, home } = await launch('dist-pretend', chatPage("return 'Slow pear. '.repeat(60) + '\\nRT-' + room + '-' + turn + '-done';"));
  await home.locator('[name=question]').fill('Which fruit is best?');
  await home.locator('[name=terms]').check();
  await home.locator('.end button').click();
  // The room is there before its chats are.
  await expect(home.locator('#current')).toBeVisible({ timeout: 1_000 });
  const first = home.locator('#steps article').first();
  await expect(first.locator('.text')).toContainText('Slow pear', { timeout: 30_000 });
  await expect(first).toContainText('Answering');
  await waitForStatus(home, 'done');
  await expect(first.locator('.text')).toHaveCount(1);
  await first.locator('.fold').click();
  await expect(first.locator('.text')).toBeHidden();
  await expect(first.locator('.preview')).toBeVisible();
  // The one line of a folded answer never makes the page wider.
  expect(await home.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth)).toBe(0);
  await home.locator('#fold-all').click();
  await expect(home.locator('#steps .folded')).toHaveCount(3);
  await home.locator('#fold-all').click();
  await expect(home.locator('#steps .folded')).toHaveCount(0);
  await context.close();
});

test('test_many_rooms_leave_the_settings_in_sight_and_the_side_can_be_wider', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  await home.evaluate(async () => {
    const rooms = Array.from({ length: 200 }, (_, index) => ({
      version: 2, id: `r${index}`, tool: 'compare', language: 'en', question: `Question ${index} about a fruit with quite a long name`, chatbots: [], evaluator: null,
      status: 'done', pauseReason: null, pauses: [], shapes: [], limits: { rounds: 1, minutes: 30 }, usedMs: 0, runningSince: null,
      createdAt: new Date().toISOString(), updatedAt: '', archived: index === 0, textAway: false, tabs: {}, steps: [],
    }));
    await chrome.storage.local.set(Object.fromEntries(rooms.map((room) => [`room:${room.id}`, room])));
  });
  await expect(home.locator('#room-list a')).toHaveCount(199);
  await expect(home.locator('#show-settings')).toBeInViewport({ ratio: 1 });
  await expect(home.locator('#show-archived')).toBeInViewport({ ratio: 1 });
  const edge = (await home.locator('#side-edge').boundingBox())!;
  await home.mouse.move(edge.x + 4, 300);
  await home.mouse.down();
  await home.mouse.move(2000, 300);
  await home.mouse.up();
  expect((await home.locator('#side').boundingBox())!.width).toBe(560);
  await context.close();
});

test('test_three_chatbots_go_two_by_two_and_the_choice_is_remembered', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  await home.locator('[name=question]').fill('Which fruit is best?');
  await expect(home.locator('[name=chatbot][value=claude]')).not.toBeChecked();
  // The options of a tool never move what is above them.
  const top = async () => (await home.locator('[name=question]').boundingBox())!.y;
  const before = await top();
  await home.locator('.tools label', { hasText: 'Discuss' }).click();
  expect(await top()).toBe(before);
  await home.setViewportSize({ width: 1890, height: 900 });
  await home.locator('.tools label', { hasText: 'Compare' }).click();
  await home.locator('[name=chatbot][value=claude]').check();
  await home.locator('[name=terms]').check();
  await home.locator('.end button').click();
  await waitForStatus(home, 'done');
  await expect(home.locator('#steps article')).toHaveCount(4);
  const tops = await home.locator('#steps article:not(.yellow)').evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(2);
  // Every kind of room has the same width, however many answers it has.
  const widths = await home.locator('#steps').evaluate((steps) => ['compare', 'conversation', 'research'].map((kind) => {
    steps.setAttribute('class', kind);
    return document.getElementById('current')!.getBoundingClientRect().width;
  }));
  expect(widths).toEqual([1088, 1088, 1088]);
  await home.locator('#steps').evaluate((steps) => { steps.setAttribute('class', 'compare'); });
  // In a narrower page they take more lines, and no title is wider than its card.
  for (const width of [1890, 1500, 1100, 400]) {
    await home.setViewportSize({ width, height: 900 });
    const cards = await home.locator('#steps article').evaluateAll((all) => all.map((card) => ({
      width: card.clientWidth, spare: card.getBoundingClientRect().right - card.querySelector('.fold')!.getBoundingClientRect().right,
    })));
    for (const card of cards) {
      expect(card.spare).toBeGreaterThan(0);
      if (width > 1000) expect(card.width).toBeGreaterThanOrEqual(400);
    }
  }
  await home.reload();
  await expect(home.locator('[name=chatbot][value=claude]')).toBeChecked();
  await context.close();
});

test('test_messages_are_in_the_language_of_the_question', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  await home.locator('[name=terms]').check();
  for (const question of ['Dime cual es la mejor fruta para el desayuno de los hijos', 'Tell me which fruit is the best for the breakfast of a child']) {
    await home.locator('#new').click();
    await home.locator('[name=question]').fill(question);
    await home.locator('.end button').click();
    await expect(home.locator('#room-question')).toHaveText(question);
  }
  const rooms = (await readRooms(home)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  expect(rooms.map((room) => room.language)).toEqual(['es', 'en']);
  await context.close();
});

test('test_compare_works_with_deepseek_mistral_and_grok', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  for (const id of ['chatgpt', 'gemini']) await home.locator(`[name=chatbot][value=${id}]`).uncheck();
  for (const id of ['deepseek', 'mistral', 'grok']) await home.locator(`[name=chatbot][value=${id}]`).check();
  await home.locator('[name=question]').fill('Which fruit is best?');
  await home.locator('[name=terms]').check();
  await home.locator('#new-room .end button').click();
  await waitForStatus(home, 'done');
  const links = await home.locator('#steps article a').evaluateAll((items) => items.map((item) => (item as HTMLAnchorElement).href.replace(/\w+$/, '')));
  for (const site of ['https://chat.deepseek.com/a/chat/s/', 'https://chat.mistral.ai/work/', 'https://grok.com/c/']) expect(links).toContain(site);
  await context.close();
});

test('test_the_third_finished_room_asks_for_a_rating_until_it_is_closed', async () => {
  const { context, home } = await launch('dist-pretend', chatPage(GOOD));
  const finish = async (): Promise<void> => {
    const id = await start(home, { tool: 'compare', rounds: 1 });
    await waitForStatus(home, 'done', { id });
    await home.evaluate((room) => (location.hash = `#room-${room}`), id);
    await expect(home.locator('#archive')).toHaveJSProperty('hidden', false);
    await expect(home.locator('#steps article')).toHaveCount(2);
  };
  const line = home.locator('#rate');
  await finish();
  await finish();
  await expect(line).toBeHidden();
  await finish();
  await expect(line).toBeVisible();
  await expect(home.locator('#rate-link')).toHaveAttribute('href', /^https:\/\/chromewebstore\.google\.com\/detail\/\w+\/reviews$/);
  if (process.env.PICTURES) await home.screenshot({ path: `${process.env.PICTURES}/rate.png` });
  await home.locator('#rate-close').click();
  await expect(line).toBeHidden();
  await finish();
  await expect(line).toBeHidden();
  await home.locator('#show-settings').click();
  await expect(home.locator('#rate-always')).toBeVisible();
  await expect(home.locator('#code')).toHaveAttribute('href', 'https://github.com/nuncaeslupus/roomtalk');
  await expect(home.locator('#code')).toBeVisible();
  await context.close();
});
