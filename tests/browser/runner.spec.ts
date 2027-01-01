import { expect, test, type BrowserContext } from '@playwright/test';
import { chatPage, GOOD, launch, order, readRoom, sentMessages, start, turnsOf, waitForStatus } from './extension.ts';

async function killBackground(context: BrowserContext): Promise<void> {
  const session = await context.browser()!.newBrowserCDPSession();
  const { targetInfos } = await session.send('Target.getTargets');
  for (const { targetId, type } of targetInfos) {
    if (type === 'service_worker') await session.send('Target.closeTarget', { targetId });
  }
  await session.detach();
}

const open = (answer = GOOD): ReturnType<typeof launch> => launch('dist-pretend', chatPage(answer));

test('test_runner_two_turns_pass_each_answer_to_the_other', async () => {
  const { context, home, chats } = await open();
  await start(home);
  const room = await waitForStatus(home, 'done');
  expect(room.steps.map((step) => [step.chatbot, step.answer, step.code])).toEqual([
    ['chatgpt', 'Apple number 1 is best.', 'done'],
    ['gemini', 'Apple number 2 is best.', 'done'],
    ['chatgpt', 'Apple number 3 is best.', 'done'],
    ['gemini', 'Apple number 4 is best.', 'done'],
  ]);
  expect(room.steps[1]!.sent).toContain('Apple number 1 is best.');
  expect(room.steps[2]!.sent).toContain('Apple number 2 is best.');
  expect(room.steps[0]!.chatId).toBe(room.steps[2]!.chatId);
  expect(room.steps[0]!.chatId).not.toBeNull();
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2', '3', '4']);
  await context.close();
});

for (const delay of [150, 700, 1_500, 2_600, 3_200, 4_500]) {
  test(`test_runner_stopped_while_sending_sends_once: after ${delay} ms`, async () => {
    const { context, home, chats } = await open();
    void start(home).catch(() => {});
    await home.waitForTimeout(delay);
    await killBackground(context);
    const room = await waitForStatus(home, 'done');
    expect(room.steps).toHaveLength(4);
    expect(turnsOf(sentMessages(chats))).toEqual(['1', '2', '3', '4']);
    await context.close();
  });
}

test('test_runner_missing_code_is_asked_for_once', async () => {
  const { context, home, chats } = await open(
    "return question.includes('did not end') ? 'RT-' + room + '-' + turn + '-more' : 'Pear ' + turn + (turn === 1 ? '' : '\\nRT-' + room + '-' + turn + '-done');",
  );
  await start(home);
  const room = await waitForStatus(home, 'done');
  expect(room.steps[0]).toMatchObject({ answer: 'Pear 1', code: 'more', codeAskedAgain: true });
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '1', '2', '3', '4']);
  await context.close();
});

test('test_runner_reads_again_a_page_that_showed_half_of_an_answer', async () => {
  // The page stops in the middle, and its chat has all of the answer: seen in Grok on 2026-12-31.
  const page = chatPage(GOOD).replace('p.textContent += parts.splice(0, step).join(\'\');', `p.textContent += parts.splice(0, step).join('');
    if (parts.length < 2) { p.textContent = 'Pe'; parts.length = 0; }`);
  const { context, home, chats } = await launch('dist-pretend', page);
  await start(home);
  const room = await waitForStatus(home, 'done');
  expect(room.steps[0]).toMatchObject({ answer: 'Apple number 1 is best.', refreshed: 1, codeAskedAgain: false });
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2', '3', '4']);
  await context.close();
});

test('test_runner_reads_again_a_mistral_page_that_stopped_before_its_first_word', async () => {
  // Its chat had all of the answer, and the page in a hidden tab went on waiting: seen on 2027-01-01.
  const page = chatPage(GOOD).replace('p.textContent += parts', "if (location.host === 'chat.mistral.ai') return; p.textContent += parts");
  const { context, home, chats } = await launch('dist-pretend', page);
  await start(home, { chatbots: ['chatgpt', 'mistral'] });
  const room = await waitForStatus(home, 'done');
  expect(room.steps.map((step) => [step.answer, step.refreshed ?? 0])).toEqual([1, 2, 3, 4].map((turn) => [`Apple number ${turn} is best.`, turn % 2 ? 0 : 1]));
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2', '3', '4']);
  await context.close();
});

test('test_runner_answer_without_code_is_never_passed_on', async () => {
  const { context, home, chats } = await open("return 'Half an answ';");
  await start(home);
  const room = await waitForStatus(home, 'paused');
  expect(room.pauseReason).toBe('no-code');
  expect(room.steps).toHaveLength(1);
  expect(sentMessages(chats)).toHaveLength(2);
  await context.close();
});

test('test_runner_continue_after_missing_code_uses_the_answer_as_it_is', async () => {
  const { context, home, chats } = await open(`if (question.includes('did not end')) return 'Sorry?'; if (turn === 1) return 'Pear'; ${GOOD}`);
  const id = await start(home);
  expect((await waitForStatus(home, 'paused')).pauseReason).toBe('no-code');
  await order(home, { order: 'continue', id });
  const room = await waitForStatus(home, 'done');
  expect(room.steps[0]).toMatchObject({ answer: 'Pear', code: null });
  expect(room.steps[1]!.sent).toContain('Pear');
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '1', '2', '3', '4']);
  await context.close();
});

test('test_runner_site_warning_pauses_and_continue_does_not_repeat', async () => {
  const { context, home, chats } = await open("setTimeout(() => { document.body.dataset.state = 'warning'; }, 1500); " + GOOD);
  const id = await start(home);
  expect((await waitForStatus(home, 'paused')).pauseReason).toBe('warning');
  expect(sentMessages(chats)).toHaveLength(1);

  const chat = context.pages().find((page) => page.url().startsWith('https://chatgpt.com'))!;
  await chat.evaluate("document.body.dataset.state = 'ready'");
  await order(home, { order: 'continue', id });
  await expect.poll(async () => (await readRoom(home)).steps.length, { timeout: 15_000 }).toBeGreaterThan(1);
  expect(turnsOf(sentMessages(chats)).filter((turn) => turn === '1')).toHaveLength(1);
  await context.close();
});

test('test_runner_stop_and_closed_window_send_nothing_more', async () => {
  const { context, home, chats } = await open();
  const id = await start(home);
  await order(home, { order: 'stop', id });
  // An alarm that was already on its way must not start anything either.
  await home.evaluate(() => chrome.alarms.create('wake', { when: Date.now() + 500 }));
  await home.waitForTimeout(5_000);
  expect((await readRoom(home)).status).toBe('stopped');
  expect((sentMessages(chats)).length).toBeLessThanOrEqual(1);
  await context.close();
});

test('test_runner_closed_window_is_opened_again_in_the_same_chat', async () => {
  const { context, home, chats } = await open();
  const id = await start(home);
  await expect.poll(async () => (await readRoom(home, id)).steps.length, { timeout: 30_000 }).toBeGreaterThan(1);
  await context.pages().find((page) => page.url().startsWith('https://chatgpt.com'))!.close();
  expect((await waitForStatus(home, 'paused')).pauseReason).toBe('closed');
  await order(home, { order: 'continue', id });
  await waitForStatus(home, 'done');
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2', '3', '4']);
  expect(chats.size).toBe(2);
  await context.close();
});

test('test_runner_loads_again_a_gemini_page_that_lost_its_connection_in_the_middle', async () => {
  const { context, home, chats } = await launch('dist-pretend', chatPage(GOOD).replace("p.textContent += parts.splice(0, step).join('');", `p.textContent += parts.splice(0, step).join('');
    if (location.host === 'gemini.google.com') { clearInterval(timer); return; }`));
  await start(home);
  const room = await waitForStatus(home, 'done');
  expect(room.steps.filter((step) => step.chatbot === 'gemini').every((step) => step.refreshed === 1)).toBe(true);
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2', '3', '4']);
  await context.close();
});

test('test_runner_after_an_update_the_open_tabs_are_closed_and_the_room_ends', async () => {
  const { context, home, chats } = await open();
  const id = await start(home);
  await expect.poll(async () => (await readRoom(home, id)).steps.length, { timeout: 30_000 }).toBeGreaterThan(1);
  const chat = context.pages().find((page) => page.url().startsWith('https://chatgpt.com'))!;
  // An update forgets the session, and leaves the tabs.
  await home.evaluate(() => chrome.storage.session.clear());
  await expect.poll(() => chat.isClosed(), { timeout: 30_000 }).toBe(true);
  await waitForStatus(home, 'done');
  expect(chats.size).toBe(2);
  await expect.poll(() => context.pages().filter((page) => page.url().startsWith('https:')).length).toBe(0);
  await context.close();
});

test('test_runner_after_a_warning_no_room_sends_to_that_site', async () => {
  const { context, home, chats } = await open(
    `if (location.host === 'chatgpt.com') setTimeout(() => { document.body.dataset.state = 'warning'; }, 1500); ${GOOD}`,
  );
  const id = await start(home);
  expect((await waitForStatus(home, 'paused', { id })).pauseReason).toBe('warning');
  const second = await start(home);
  await order(home, { order: 'delete', id });
  await home.waitForTimeout(4_000);
  expect((await readRoom(home, second)).status).toBe('waiting');
  expect(sentMessages(chats)).toHaveLength(1);
  await order(home, { order: 'allow', chatbot: 'chatgpt' });
  await expect.poll(() => sentMessages(chats).length, { timeout: 20_000 }).toBe(2);
  await context.close();
});

test('test_runner_page_that_goes_blank_after_sending_is_loaded_again', async () => {
  // As Claude did in a tab that nobody saw: the chat has its address, and the page shows nothing.
  const { context, home, chats } = await open(`if (turn === 1) setInterval(() => { log.replaceChildren(); document.body.dataset.state = 'unknown'; }, 20); ${GOOD}`);
  await start(home, { rounds: 1 });
  const room = await waitForStatus(home, 'done');
  expect(room.pauses).toEqual([]);
  expect(room.steps[0]!.refreshed).toBe(1);
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2']);
  await context.close();
});

test('test_runner_page_that_hangs_is_opened_again_and_holds_nobody', async () => {
  test.setTimeout(150_000);
  // As Claude did with a long answer: the page does nothing any more, not even load again.
  const { context, home, chats } = await open(`if (turn === 1) setTimeout(() => { for (const end = Date.now() + 100_000; Date.now() < end;); }, 1_500); ${GOOD}`);
  await start(home, { rounds: 1 });
  const room = await waitForStatus(home, 'done', { timeout: 90_000 });
  expect(room.pauses).toEqual([]);
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2']);
  await context.close();
});

test('test_runner_page_that_hangs_again_and_again_does_not_pause_the_room', async () => {
  test.setTimeout(240_000);
  // Only the fourth page of Gemini works, as when the computer is short of memory.
  const { context, home, chats } = await launch('dist-pretend', chatPage(GOOD).replace('<script>', `<script>
    if (location.host === 'gemini.google.com' && (localStorage.pages = Number(localStorage.pages ?? 0) + 1) < 4) setTimeout(() => { for (const end = Date.now() + 200_000; Date.now() < end;); }, 1_500);`));
  await start(home, { rounds: 1, chatbots: ['gemini', 'chatgpt'] });
  const room = await waitForStatus(home, 'done', { timeout: 200_000 });
  expect(room.pauses).toEqual([]);
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2']);
  await context.close();
});

test('test_runner_loads_again_a_gemini_page_that_never_wrote_a_word', async () => {
  const { context, home, chats } = await launch('dist-pretend', chatPage(GOOD, { savesLate: true }).replace("p.textContent += parts.splice(0, step).join('');", `
    if (location.host === 'gemini.google.com' && !localStorage.stuck) { localStorage.stuck = 1; clearInterval(timer); return; }
    p.textContent += parts.splice(0, step).join('');`));
  await start(home, { rounds: 1 });
  const room = await waitForStatus(home, 'done');
  expect(room.pauses).toEqual([]);
  expect(room.steps.find((step) => step.chatbot === 'gemini')!.refreshed).toBe(1);
  // Gemini lost the chat, so nothing of the first try is there.
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2']);
  await context.close();
});

test('test_runner_a_busy_chatbot_makes_only_its_messages_wait', async () => {
  // This ChatGPT writes and never ends.
  const { context, home, chats } = await open(`if (location.host === 'chatgpt.com') {
    fetch('/log', { method: 'POST', body: JSON.stringify({ path: location.pathname, messages: [['user', question]] }) });
    add('user', question); add('assistant', 'Well'); document.body.dataset.state = 'writing'; throw new Error('busy');
  } ${GOOD}`);
  const first = await start(home);
  await expect.poll(() => sentMessages(chats).length, { timeout: 20_000 }).toBe(1);
  const second = await start(home, { tool: 'compare' });
  await expect.poll(async () => (await readRoom(home, second)).steps.map((step) => [step.chatbot, step.answer !== null]).sort(), { timeout: 20_000 })
    .toEqual([['chatgpt', false], ['gemini', true]]);
  // Its clock does not run while it only waits.
  expect(await readRoom(home, second)).toMatchObject({ status: 'waiting', runningSince: null });
  expect((await readRoom(home, first)).status).toBe('running');
  expect(sentMessages(chats)).toHaveLength(2);
  await order(home, { order: 'stop', id: first });
  await expect.poll(() => sentMessages(chats).length, { timeout: 20_000 }).toBe(3);
  await context.close();
});

test('test_runner_skipping_the_limits_goes_on_at_once', async () => {
  const { context, home } = await open(GOOD);
  await home.evaluate(() => chrome.storage.local.set({ sent: { chatgpt: Array.from({ length: 80 }, () => Date.now() - 3_600_000) } }));
  await start(home, { rounds: 1 });
  await waitForStatus(home, 'paused');
  await home.locator('#room-list a').click();
  await home.locator('#see-limits').click();
  await expect(home.locator('#skip-limits')).not.toBeChecked();
  await home.locator('#skip-limits').check();
  await waitForStatus(home, 'done');
  await context.close();
});

test('test_runner_day_limit_waits_without_sending_and_goes_on_by_itself', async () => {
  const { context, home, chats } = await open(GOOD);
  await home.evaluate(() => chrome.storage.local.set({ sent: { chatgpt: Array.from({ length: 80 }, () => Date.now() - 3_600_000) } }));
  await start(home, { rounds: 1 });
  const paused = await waitForStatus(home, 'paused');
  expect(paused.pauseReason).toBe('day-limit');
  expect(paused.resumeAt! - Date.now()).toBeGreaterThan(22.9 * 3_600_000);
  expect(sentMessages(chats).filter((text) => text.includes('-1-'))).toHaveLength(0);
  await home.locator('#room-list a').click();
  await expect(home.locator('#pause-text')).toContainText('its maximum for one day');
  // A day later.
  await home.evaluate(async (room) => {
    await chrome.storage.local.set({ sent: {}, [`room:${room.id}`]: { ...room, resumeAt: 1 } });
    await chrome.alarms.create('resume', { when: Date.now() });
  }, paused as never as { id: string });
  await waitForStatus(home, 'done');
  await home.locator('#show-settings').click();
  await expect(home.locator('#used-today')).toContainText('ChatGPT 1');
  await context.close();
});
