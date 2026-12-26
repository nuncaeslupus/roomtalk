import { expect, test } from '@playwright/test';
import { chatPage, GOOD, launch, readRoom, sentMessages, start, waitForStatus } from './extension.ts';

test('test_runner_two_messages_at_once_waits_for_both', async () => {
  // ChatGPT needs about seven seconds more than Gemini.
  const { context, home, chats } = await launch(
    'dist-pretend',
    chatPage(`if (location.host === 'chatgpt.com' && turn < 3) return 'Pear '.repeat(70) + '\\nRT-' + room + '-' + turn + '-done'; ${GOOD}`),
  );
  const id = await start(home, { tool: 'compare', evaluator: 'gemini', rounds: 1 });
  await expect.poll(async () => (await readRoom(home, id)).steps.map((step) => step.phase), { timeout: 30_000 }).toEqual(['sent', 'answered']);
  expect(sentMessages(chats)).toHaveLength(2);

  const room = await waitForStatus(home, 'done', { id });
  expect(room.steps.map((step) => [step.chat, step.round])).toEqual([['chatgpt', 1], ['gemini', 1], ['evaluator', 2]]);
  const [, answer] = room.steps;
  expect(room.steps[2]!.sent).toContain(answer!.answer);
  // The evaluator works in a chat of its own.
  expect(chats.size).toBe(3);
  await context.close();
});

test('test_rooms_wait_for_their_turn', async () => {
  const { context, home, chats } = await launch('dist-pretend', chatPage(GOOD));
  const first = await start(home, { tool: 'compare', rounds: 1 });
  const second = await start(home, { tool: 'compare', rounds: 1 });
  expect((await readRoom(home, second)).status).toBe('waiting');
  await waitForStatus(home, 'done', { id: first });
  await waitForStatus(home, 'done', { id: second });
  expect(sentMessages(chats).map((text) => /RT-(\w{4})/.exec(text)![1])).toEqual([first, first, second, second]);
  await context.close();
});
