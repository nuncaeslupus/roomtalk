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
