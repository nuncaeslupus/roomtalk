import { expect, test } from '@playwright/test';
import { chatPage, GOOD, launch, order, readRoom, sentMessages, start, turnsOf, waitForStatus } from './extension.ts';

/** When Chrome is closed, counted from the start of the room or from the last time it was opened. */
const CLOSINGS = [
  [300, 1_500, 3_000, 4_500],
  [900, 5_000, 700, 2_000],
  [1_800, 2_400, 3_600, 5_500],
  [2_700, 400, 4_000, 1_200],
  [6_000, 1_000, 5_200, 3_300],
];

for (const moments of CLOSINGS) {
  test(`test_restart_during_answer_continues_without_repeating: ${moments.join(', ')} ms`, async () => {
    test.setTimeout(150_000);
    // Long answers, so that Chrome is often closed while one is being written.
    const page = chatPage(GOOD.replace("'Apple number '", "'Apple '.repeat(20) + 'number '"));
    let opened = await launch('dist-pretend', page);
    const { chats, profile } = opened;
    const id = await start(opened.home);
    for (const moment of moments) {
      await opened.home.waitForTimeout(moment);
      await opened.context.close();
      opened = await launch('dist-pretend', page, { chats, profile });
      const room = await readRoom(opened.home, id);
      // Nobody can know whether that message went: the user decides.
      if (room.pauseReason === 'unsure' && sentMessages(chats).length === 0) await order(opened.home, { order: 'continue', id });
    }
    let room = await readRoom(opened.home, id);
    if (room.pauseReason !== 'unsure') {
      room = await waitForStatus(opened.home, 'done', { id });
      expect(turnsOf(sentMessages(chats))).toEqual(['1', '2', '3', '4']);
      expect(room.steps.map((step) => step.copies)).toEqual([1, 1, 1, 1]);
    }
    expect(new Set(sentMessages(chats)).size).toBe(sentMessages(chats).length);
    await opened.context.close();
  });
}

test('test_restart_before_anything_was_sent_needs_no_help', async () => {
  const page = chatPage(GOOD);
  const { context, home, chats, profile } = await launch('dist-pretend', page);
  const id = await start(home, { tool: 'compare', rounds: 1 });
  await expect.poll(async () => Object.keys((await readRoom(home, id)).tabs)).toHaveLength(2);
  // The chats wait for a quiet page before they write, so this is still too early for them.
  await context.close();
  expect(sentMessages(chats)).toEqual([]);
  const again = await launch('dist-pretend', page, { chats, profile });
  expect(await waitForStatus(again.home, 'done', { id })).toMatchObject({ pauses: [] });
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2']);
  await again.context.close();
});

const LONG = GOOD.replace("'Apple number '", "'Apple '.repeat(60) + 'number '");

test('test_restart_after_the_site_lost_the_chat_asks_again_by_itself', async () => {
  const page = chatPage(LONG, { savesLate: true });
  const { context, home, chats, profile } = await launch('dist-pretend', page);
  const request = { tool: 'compare', rounds: 1 } as const;
  const id = await start(home, request);
  const second = await start(home, request);
  await expect.poll(async () => (await readRoom(home, id)).steps.map((step) => step.chatId !== null), { timeout: 15_000 }).toEqual([true, true]);
  const before = await readRoom(home, id);
  await context.close();
  expect(sentMessages(chats)).toEqual([]);

  const again = await launch('dist-pretend', page, { chats, profile });
  const room = await waitForStatus(again.home, 'done', { id });
  expect(room.pauses).toEqual([]);
  expect(room.steps[0]!.chatId).not.toBe(before.steps[0]!.chatId);
  await waitForStatus(again.home, 'done', { id: second });
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '1', '2', '2']);
  await again.context.close();
});

test('test_restart_before_gemini_gives_an_address_needs_no_help', async () => {
  // The address comes five seconds after the message, as in the real site.
  const page = chatPage(LONG, { savesLate: true }).replace("history.pushState(", "setTimeout((...to) => history.pushState(...to), 5_000, ");
  // Slower before Chrome closes: a busy computer can need seconds between the two messages.
  const slow = page.replace('5_000, ', '60_000, ').replace('}, 100);', '}, 2_000);');
  const { context, home, chats, profile } = await launch('dist-pretend', slow);
  const id = await start(home, { tool: 'compare', rounds: 1 });
  await expect.poll(async () => (await readRoom(home, id)).steps.map((step) => [step.phase, step.chatId]), { timeout: 30_000 }).toEqual([['sent', null], ['sent', null]]);
  await context.close();

  const again = await launch('dist-pretend', page, { chats, profile });
  // ChatGPT keeps such chats, so for that one the user decides.
  await expect.poll(async () => (await readRoom(again.home, id)).pauseReason, { timeout: 15_000 }).toBe('unsure');
  await order(again.home, { order: 'continue', id });
  const room = await waitForStatus(again.home, 'done', { id });
  expect(room.pauses).toEqual(['unsure']);
  expect(turnsOf(sentMessages(chats))).toEqual(['1', '2']);
  await again.context.close();
});

for (const knowsChat of [true, false]) {
  test(`test_room_that_came_back_stopped_goes_on: ${knowsChat ? 'reads the final word from its chat' : 'asks again without a chat'}`, async () => {
    const page = chatPage(LONG);
    const { context, home, chats } = await launch('dist-pretend', page);
    const id = await start(home, { tool: 'compare', rounds: 1, evaluator: 'chatgpt' });
    await expect.poll(async () => (await readRoom(home, id)).steps.find((step) => step.chat === 'evaluator')?.chatId ?? null, { timeout: 30_000 }).not.toBeNull();
    const room = await readRoom(home, id);
    await context.close();

    // The extension was removed and installed again: the room comes from the storage, without its tabs.
    const steps = room.steps.map((step) => (step.chat === 'evaluator' && !knowsChat ? { ...step, chatId: null } : step));
    const again = await launch('dist-pretend', page, { chats });
    await again.home.evaluate((back) => chrome.storage.local.set({ [`room:${back.id}`]: back }), { ...room, steps, status: 'stopped' as const, tabs: {}, runningSince: null });
    await again.home.locator('#room-list a').first().click();
    await expect(again.home.locator('#pause-text')).toContainText('What is missing is read from its chat');
    await again.home.locator('#continue').click();
    const done = await waitForStatus(again.home, 'done', { id });
    expect(done.pauses).toEqual([]);
    expect(done.steps.at(-1)!.answer).toContain('number 3 is best.');
    expect(turnsOf(sentMessages(chats))).toEqual(knowsChat ? ['1', '2', '3'] : ['1', '2', '3', '3']);
    await expect(again.home.locator('#pause')).toBeHidden();
    await again.context.close();
  });
}
