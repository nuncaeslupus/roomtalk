import { expect, test } from 'vitest';
import { answersDone } from '../../src/core/research/parts.ts';
import { progressFile } from '../../src/core/research/progress-file.ts';
import { progressOf, withTime } from '../../src/core/research/progress.ts';
import { TOOLS } from '../../src/core/tools/index.ts';
import type { NextMessage } from '../../src/core/tools/types.ts';
import { playResearch, researchRoom } from './research-room.ts';
import { answered } from './rooms.ts';

const MINUTE = 60_000;
const whole = playResearch(researchRoom({ rounds: 2 })).room;
const upTo = (count: number): typeof whole => ({ ...whole, status: 'running', runningSince: null, usedMs: 0, steps: whole.steps.slice(0, count) });

test('test_progress_shows_every_stage_from_the_plan_to_the_conclusions', () => {
  const at = upTo(3);
  const { stages, current, done, total, percent } = progressOf(at);
  expect(stages.map(({ id, state }) => `${id} ${state}`)).toEqual(['plan done', 'Q-001 left', 'Q-002 left', 'end left']);
  expect(current?.id).toBe('Q-001');
  expect([done, total]).toEqual([0, 2]);
  expect(percent).toBeGreaterThan(0);
  const last = progressOf({ ...whole, status: 'done' });
  expect([last.percent, last.done, last.current]).toEqual([100, 2, undefined]);
});

test('test_progress_topics_over_the_maximum_are_apart', () => {
  const { stages, extra } = progressOf({ ...upTo(3), limits: { rounds: 1, minutes: 60 } });
  expect(stages.map(({ id }) => id)).toEqual(['plan', 'Q-001', 'end']);
  expect(extra.map(({ id }) => id)).toEqual(['Q-002']);
});

test('test_progress_time_left_needs_one_measure_of_each_phase', () => {
  expect(progressOf(upTo(3)).minutesLeft).toBeNull();
  const times = { brief: [10 * MINUTE], together: [30 * MINUTE], review: [5 * MINUTE] };
  const all = progressOf({ ...upTo(3), times }).minutesLeft!;
  // Two topics and the conclusions, less what is done.
  expect(all).toBeGreaterThan(45);
  expect(all).toBeLessThanOrEqual(95);
  expect(withTime({ ...upTo(2), usedMs: 7 * MINUTE }, 0).times).toEqual({ brief: [7 * MINUTE] });
});

test('test_progress_parts_that_are_written_are_done', () => {
  expect(answersDone('brief', '')).toBe(0);
  expect(answersDone('brief', '## RT-PREFLIGHT\nOne')).toBe(0);
  expect(answersDone('brief', '## RT-PREFLIGHT\nOne\n## RT-HYPOTHESES\nTwo')).toBe(1);
  expect(answersDone('review', '## RT-FINDING\nOne\n## RT-HYPOTHESES\nTwo')).toBe(1);
});

test('test_progress_file_says_where_it_is_and_escapes', () => {
  const file = progressFile({ ...upTo(3), title: 'Figs <b> & co', language: 'es' });
  expect(file.name).toMatch(/^\d+ % · Tema 1 de 2 · Figs/);
  expect(file.html).toContain('Figs &lt;b&gt; &amp; co');
  expect(file.html).toContain('⏳');
  expect(progressFile({ ...upTo(3), status: 'paused', pauseReason: 'review' }).html).toContain('waits for your answer');
});

test('test_progress_new_topics_come_after_the_conclusions_that_are_done', () => {
  const finished = playResearch(researchRoom({ rounds: 1 })).room;
  expect(progressOf({ ...finished, status: 'done' }).extra.map(({ id }) => id)).toEqual(['Q-003', 'Q-002']);
  const more: typeof finished = { ...finished, status: 'running', limits: { rounds: 2, minutes: 60 }, says: [{ turn: finished.steps.at(-1)!.turn, kind: 'go', text: 'Go on', extra: [] }] };
  const [direct] = TOOLS.research.next(more) as NextMessage[];
  const writing = answered(more, direct!, '');
  const open: typeof finished = { ...writing, steps: writing.steps.map((step) => (step.part === 'direct' ? { ...step, answer: null, phase: 'sent' } : step)) };
  const old = finished.steps.at(-1)!.chat;
  const at = progressOf(open);
  expect(at.stages.map(({ id, state }) => `${id} ${state}`)).toEqual(['plan done', 'Q-001 done', `${old} done`, `direct-${open.steps.at(-1)!.turn} active`, 'Q-003 left', 'end left']);
  expect(at.current?.id).toMatch(/^direct-/);
  expect(progressFile(open).name).toContain('Topic 2 of 2');
  const over = playResearch(more).room;
  expect(progressOf({ ...over, status: 'done' }).stages.map(({ id, state }) => `${id} ${state}`)).toEqual(['plan done', 'Q-001 done', `${old} done`, expect.stringMatching(/^Q-\d+ done$/), 'end done']);
});
