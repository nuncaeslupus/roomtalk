import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { chatPage, launch, order, readRoom, sentMessages, start, waitForStatus } from './extension.ts';

const GOOD = "return 'Apple number ' + turn + ' is best.\\nRT-' + room + '-' + turn + '-done';";

async function killBackground(context: BrowserContext): Promise<void> {
  const session = await context.browser()!.newBrowserCDPSession();
  const { targetInfos } = await session.send('Target.getTargets');
  for (const { targetId, type } of targetInfos) {
    if (type === 'service_worker') await session.send('Target.closeTarget', { targetId });
  }
  await session.detach();
}

const turnsOf = (messages: string[]): string[] => messages.map((text) => /RT-\w{4}-(\d+)-/.exec(text)![1]!).sort();

async function open(answer = GOOD): Promise<{ context: BrowserContext; home: Page }> {
  return launch('dist-pretend', chatPage(answer));
}

test('test_runner_two_turns_pass_each_answer_to_the_other', async () => {
  const { context, home } = await open();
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
  expect(turnsOf(await sentMessages(context))).toEqual(['1', '2', '3', '4']);
  await context.close();
});

for (const delay of [150, 700, 1_500, 2_600, 3_200, 4_500]) {
  test(`test_runner_stopped_while_sending_sends_once: after ${delay} ms`, async () => {
    const { context, home } = await open();
    void start(home).catch(() => {});
    await home.waitForTimeout(delay);
    await killBackground(context);
    const room = await waitForStatus(home, 'done');
    expect(room.steps).toHaveLength(4);
    expect(turnsOf(await sentMessages(context))).toEqual(['1', '2', '3', '4']);
    await context.close();
  });
}

test('test_runner_missing_code_is_asked_for_once', async () => {
  const { context, home } = await open(
    "return question.includes('did not end') ? 'RT-' + room + '-' + turn + '-more' : 'Pear ' + turn + (turn === 1 ? '' : '\\nRT-' + room + '-' + turn + '-done');",
  );
  await start(home);
  const room = await waitForStatus(home, 'done');
  expect(room.steps[0]).toMatchObject({ answer: 'Pear 1', code: 'more', codeAskedAgain: true });
  expect(turnsOf(await sentMessages(context))).toEqual(['1', '1', '2', '3', '4']);
  await context.close();
});

test('test_runner_answer_without_code_is_never_passed_on', async () => {
  const { context, home } = await open("return 'Half an answ';");
  await start(home);
  const room = await waitForStatus(home, 'paused');
  expect(room.pauseReason).toBe('no-code');
  expect(room.steps).toHaveLength(1);
  expect(await sentMessages(context)).toHaveLength(2);
  await context.close();
});

test('test_runner_continue_after_missing_code_uses_the_answer_as_it_is', async () => {
  const { context, home } = await open(`if (question.includes('did not end')) return 'Sorry?'; if (turn === 1) return 'Pear'; ${GOOD}`);
  await start(home);
  expect((await waitForStatus(home, 'paused')).pauseReason).toBe('no-code');
  await order(home, { order: 'continue' });
  const room = await waitForStatus(home, 'done');
  expect(room.steps[0]).toMatchObject({ answer: 'Pear', code: null });
  expect(room.steps[1]!.sent).toContain('Pear');
  expect(turnsOf(await sentMessages(context))).toEqual(['1', '1', '2', '3', '4']);
  await context.close();
});

test('test_runner_site_warning_pauses_and_continue_does_not_repeat', async () => {
  const { context, home } = await open("setTimeout(() => { document.body.dataset.state = 'warning'; }, 1500); " + GOOD);
  await start(home);
  expect((await waitForStatus(home, 'paused')).pauseReason).toBe('warning');
  expect(await sentMessages(context)).toHaveLength(1);

  const chat = context.pages().find((page) => page.url().startsWith('https://chatgpt.com'))!;
  await chat.evaluate("document.body.dataset.state = 'ready'");
  await order(home, { order: 'continue' });
  await expect.poll(async () => (await readRoom(home)).steps.length, { timeout: 15_000 }).toBeGreaterThan(1);
  expect(turnsOf(await sentMessages(context)).filter((turn) => turn === '1')).toHaveLength(1);
  await context.close();
});

test('test_runner_stop_and_closed_window_send_nothing_more', async () => {
  const { context, home } = await open();
  await start(home);
  await order(home, { order: 'stop' });
  // An alarm that was already on its way must not start anything either.
  await home.evaluate(() => chrome.alarms.create('wake', { when: Date.now() + 500 }));
  await home.waitForTimeout(5_000);
  expect((await readRoom(home)).status).toBe('stopped');
  expect((await sentMessages(context)).length).toBeLessThanOrEqual(1);
  await context.close();
});
