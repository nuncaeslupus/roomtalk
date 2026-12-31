import { describe, expect, test } from 'vitest';
import { heldBy } from '../../src/core/held.ts';
import { knownOf } from '../../src/core/research/checks.ts';
import { changeGuest, marksOf, proposalOf } from '../../src/core/research/guests.ts';
import { progressFile } from '../../src/core/research/progress-file.ts';
import { progressOf } from '../../src/core/research/progress.ts';
import { withoutBlocks } from '../../src/core/research/prompts.ts';
import type { Room, Step } from '../../src/core/room.ts';
import { TOOLS } from '../../src/core/tools/index.ts';
import type { NextMessage } from '../../src/core/tools/types.ts';
import { goodAnswer, playResearch, researchRoom } from './research-room.ts';

const askedIn = (room: Room, topic: string): string[] => room.steps.filter((step) => step.part === 'opinion' && step.chat.startsWith(topic)).map(({ chatbot }) => chatbot);
const start = (count: number, room = playResearch(researchRoom()).room): Room => ({ ...room, status: 'running', steps: room.steps.slice(0, count) });
/** Topic 1 with its brief done, and the lead and both guests at work. */
const working = (): Room => {
  const room = start(5);
  return { ...room, steps: room.steps.map((step): Step => (step.part === 'study' || step.part === 'opinion' ? { ...step, answer: null, phase: 'sent' } : step)) };
};

describe('removing a chatbot', () => {
  test('test_guest_removed_from_one_topic_is_asked_again_in_the_next', () => {
    const { room } = playResearch(changeGuest(start(1), { chatbot: 'gemini', change: 'drop', topic: 'Q-001' }));
    expect([askedIn(room, 'Q-001'), askedIn(room, 'Q-003')]).toEqual([['claude'], ['gemini', 'claude']]);
    expect(room.steps.at(-1)!.part).toBe('synthesis');
  });

  test('test_guest_removed_from_the_research_drops_its_message_and_never_uses_its_number_again', () => {
    const before = working();
    const room = changeGuest(before, { chatbot: 'claude', change: 'drop', topic: null });
    expect(room.steps.map(({ part, chatbot }) => `${chatbot} ${part}`)).toEqual(['chatgpt plan', 'chatgpt brief', 'chatgpt study', 'gemini opinion']);
    expect(room.lastTurn).toBe(5);
    // An answer that is there already stays.
    expect(changeGuest(start(5), { chatbot: 'claude', change: 'drop', topic: null }).steps).toHaveLength(5);
    expect(changeGuest(before, { chatbot: 'chatgpt', change: 'drop', topic: null })).toBe(before);
  });

  test('test_guest_that_comes_back_answers_before_the_review', () => {
    const off = changeGuest(working(), { chatbot: 'claude', change: 'drop', topic: 'Q-001' });
    const done: Room = { ...off, steps: off.steps.map((step) => ({ ...step, answer: step.answer ?? goodAnswer(off, step.part), phase: 'answered' })) };
    expect((TOOLS.research.next(done) as NextMessage[]).map(({ part }) => part)).toEqual(['review']);
    const back = changeGuest(done, { chatbot: 'claude', change: 'bring', topic: 'Q-001' });
    expect((TOOLS.research.next(back) as NextMessage[]).map(({ part, chatbot }) => `${chatbot} ${part}`)).toEqual(['claude opinion']);
  });

  test('test_guest_nobody_left_and_the_lead_still_does_its_research', () => {
    let room = start(1);
    for (const chatbot of ['gemini', 'claude'] as const) room = changeGuest(room, { chatbot, change: 'drop', topic: null });
    const { room: end } = playResearch(room);
    expect(end.steps.map(({ part }) => part)).toEqual(['plan', 'brief', 'study', 'review', 'brief', 'study', 'review', 'synthesis']);
    expect(end.steps[2]!.sent).toContain('without other researchers');
    expect(withoutBlocks(end.steps[3]!.sent)).toContain('There are no second opinions');
    expect(progressOf({ ...end, status: 'done' }).percent).toBe(100);
  });

  test('test_guest_removed_keeps_no_room_waiting_and_is_apart_in_the_progress', () => {
    const waiting: Room = { ...working(), status: 'waiting' };
    expect(heldBy(waiting, new Set(['claude']))).toBe('claude');
    const room = changeGuest(waiting, { chatbot: 'claude', change: 'drop', topic: 'Q-001' });
    expect(heldBy(room, new Set(['claude']))).toBeUndefined();
    const [, first, second] = progressOf(room).stages;
    expect([first, second].map((stage) => stage!.phases[1]!.tasks.map(({ isOut }) => isOut === true))).toEqual([[false, false, true], [false, false, false]]);
    expect(progressFile(room).html).toContain('ChatGPT and Gemini research');
  });
});

describe('marks of the lead', () => {
  test('test_marks_are_read_as_the_lead_writes_them', () => {
    const all = ['chatgpt', 'gemini', 'claude'] as const;
    expect(marksOf('**ChatGPT-1** — calidad 4/5\nIt agrees with Gemini-1, 1/5 of the claims.\n\n**Gemini-1** — calidad 1/5. Bad.', [...all])).toEqual({ chatgpt: 4, gemini: 1 });
    expect(marksOf('Gemini-1: quality 4. Claude-1: quality 5.', [...all])).toEqual({ gemini: 4, claude: 5 });
    expect(marksOf('#### Gemini-1\n- Claims: 3 sources, 2 of 5 checked\n- **Quality (1-5):** 2.5', [...all])).toEqual({ gemini: 2.5 });
    expect(marksOf('| Name | Mark |\n|---|---|\n| Claude-1 | 2/5 |', [...all])).toEqual({ claude: 2 });
    expect(marksOf('Gemini-1 was fine, 12/5/2026.', [...all])).toEqual({});
  });

  const rated = (marks: number[]): Room => {
    let topic = 0;
    const room = playResearch(researchRoom({ rounds: marks.length }), [], (now, part) => {
      const text = goodAnswer(now, part);
      return part === 'review' ? text.replace('Gemini-1: quality 4', `Gemini-1: quality ${marks[topic++]}`) : text;
    }).room;
    return { ...room, steps: room.steps.map((step) => ({ ...step, endedAt: `2026-01-01T00:00:${String(step.turn).padStart(2, '0')}.000Z` })) };
  };
  const proposed = (room: Room): unknown => proposalOf(room, knownOf(room));

  test('test_proposal_needs_two_low_marks_in_a_row', () => {
    expect(proposed(rated([1]))).toBeNull();
    expect(proposed(rated([2, 3]))).toBeNull();
    expect(proposed(rated([1, 4, 2]))).toBeNull();
    expect(proposed(rated([4, 2, 1]))).toEqual({ chatbot: 'gemini', marks: [2, 1] });
  });

  test('test_proposal_that_the_user_refused_waits_for_two_more', () => {
    const room = rated([2, 1, 1]);
    const afterTopic = (n: number): Date => new Date(room.steps.filter((step) => step.part === 'review')[n - 1]!.endedAt!);
    const gemini = { chatbot: 'gemini', topic: null } as const;
    expect(proposed(changeGuest(room, { ...gemini, change: 'keep' }, afterTopic(2)))).toBeNull();
    expect(proposed(changeGuest(room, { ...gemini, change: 'keep' }, afterTopic(1)))).toEqual({ chatbot: 'gemini', marks: [1, 1] });
    expect(proposed(changeGuest(room, { ...gemini, change: 'drop' }))).toBeNull();
    expect(proposed(changeGuest(room, { ...gemini, change: 'bring' }))).toBeNull();
  });
});
