import { expect, test } from 'vitest';
import { roomToMarkdown } from '../../src/core/export.ts';
import { roomFiles } from '../../src/core/files.ts';
import { documentOf } from '../../src/core/research/document.ts';
import { withoutBlocks } from '../../src/core/research/prompts.ts';
import { hasMoreTopics, partOfStep, readResearch } from '../../src/core/research/research.ts';
import { readItems, readQueue, readSections } from '../../src/core/research/sections.ts';
import { toWebPage } from '../../src/core/research/web-page.ts';
import type { Room } from '../../src/core/room.ts';
import { play, roomOf } from './rooms.ts';

const PLAN = `## RT-TITLE
**The best fruit**

## RT-PROJECT
- Domain: fruit

## RT\\-QUEUE
| ID | Topic | Question |
| --- | --- | --- |
| new | Apples | Are apples good? |
| new | Pears | Are pears \\| quinces good? |`;
const BRIEF = '## RT-BRIEF\nBrief about fruit.\n\n### Hypotheses\n- H1\n\n## RT-RESEARCH\nSECRET-OWN-FINDING';
const REVIEW = `## RT-FINDING
Yes. VALIDATED.
## RT-RULES
- **VALIDATED SHOULD.** Eat them. Supersedes R-1
## RT-DISCARDED
- Juice, because of sugar
## RT-NOTES
# Long answer
See Q-001 and R-1.
## RT-REFERENCES
- Apple Study, A. Author, 2020, Fruit, https://example.org/a
## RT-QUEUE
| ID | Topic | Question |
|---|---|---|
| new | Figs | Are figs good? |
## RT-SUMMARY
Apples are fine.`;

const three = { tool: 'research', chatbots: ['chatgpt', 'gemini', 'claude'] } as const;
/** Turns: plan, then for each topic the brief, two answers and the review, then the conclusions. */
const answer = (turn: number): string =>
  turn === 1 ? PLAN : (['OPINION', REVIEW, BRIEF, 'OPINION'] as const)[turn % 4]!;
const run = (rounds: number, most?: number): Room =>
  play(roomOf({ ...three, chatbots: [...three.chatbots], rounds }), (turn) => {
    const isEnd = turn === 2 + rounds * 4;
    return isEnd ? '## RT-SYNTHESIS\nEat apples (Q-001).' : answer(turn);
  }, undefined, most);

test('test_research_order_of_messages_and_a_new_chat_for_each_topic', () => {
  const room = run(2);
  expect(room.status).toBe('done');
  expect(room.steps.map((step) => `${step.chatbot} ${step.chat} ${partOfStep(room, step)}`)).toEqual([
    'chatgpt plan plan',
    'chatgpt Q-001-lead brief', 'gemini Q-001-gemini opinion', 'claude Q-001-claude opinion', 'chatgpt Q-001-lead review',
    'chatgpt Q-003-lead brief', 'gemini Q-003-gemini opinion', 'claude Q-003-claude opinion', 'chatgpt Q-003-lead review',
    'chatgpt end-2 synthesis',
  ]);
});

test('test_research_others_get_only_the_brief', () => {
  const { steps } = run(1);
  expect(steps[2]!.sent).toContain('Brief about fruit.');
  expect(steps[2]!.sent).toContain('### Hypotheses');
  expect(steps[2]!.sent).not.toMatch(/SECRET-OWN-FINDING|DOCUMENT|RT-/);
  expect(steps[4]!.sent).toContain('---------- Gemini-1 ----------\nOPINION');
});

test('test_research_lead_gets_the_whole_document_in_each_topic', () => {
  const { steps } = run(2);
  for (const part of ['Domain: fruit', 'Long answer', 'Juice, because of sugar', 'https://example.org/a', 'Apples are fine.']) expect(steps[5]!.sent).toContain(part);
  // Its record does not repeat what is in the room already.
  expect(withoutBlocks(steps[5]!.sent)).not.toContain('Long answer');
  expect(withoutBlocks(steps[4]!.sent)).not.toContain('OPINION');
});

test('test_research_queue_keeps_forgotten_topics_and_names_new_ones', () => {
  const known = readResearch(run(1));
  // The lead forgot Pears, and named Figs as new.
  expect(known.queue.map(({ id, topic }) => `${id} ${topic}`)).toEqual(['Q-003 Figs', 'Q-002 Pears']);
  expect(known.queue[1]!.question).toBe('Are pears | quinces good?');
  expect(known.findings.map(({ id, finding }) => [id, finding])).toEqual([['Q-001', 'Yes. VALIDATED.']]);
  expect(hasMoreTopics(run(1))).toBe(true);
  // The second topic repeats Figs, which is no longer new.
  expect(readResearch(run(2)).queue.map(({ id }) => id)).toEqual(['Q-002']);
});

test('test_research_rules_are_numbered_and_superseded_never_deleted', () => {
  const { rules, discarded, version } = readResearch(run(2));
  expect(rules.map(({ id, supersededBy }) => [id, supersededBy])).toEqual([['R-1', 'R-2'], ['R-2', null]]);
  expect(discarded.map(({ id }) => id)).toEqual(['DA-1', 'DA-2']);
  expect(version).toBe('1.2');
});

test('test_research_takes_more_topics_after_its_conclusions', () => {
  const room = run(1);
  const more = play({ ...room, limits: { ...room.limits, rounds: 2 } }, answer);
  expect(more.steps.slice(6).map((step) => step.chat)).toEqual(['Q-003-lead', 'Q-003-gemini', 'Q-003-claude', 'Q-003-lead', 'end-2']);
});

test('test_research_asks_only_the_chatbots_that_did_not_answer_yet', () => {
  const room = run(1);
  // Stopped with one of the two answers.
  const stopped = { ...room, steps: room.steps.slice(0, 3) };
  expect(play(stopped, answer, undefined, 4).steps[3]!.chat).toBe('Q-001-claude');
});

test('test_research_goes_on_when_answers_have_no_parts', () => {
  const room = play(roomOf({ ...three, chatbots: ['chatgpt', 'gemini'], rounds: 3 }), (turn) => `Plain answer number ${turn} about fruit.`);
  const known = readResearch(room);
  expect(known.findings).toHaveLength(1);
  expect(known.findings[0]).toMatchObject({ question: 'Secret question', finding: 'Plain answer number 4 about fruit.' });
  expect(room.steps[2]!.sent).toContain('Secret question');
  expect(known.synthesis).toContain('number 5');
});

test('test_research_long_document_leaves_out_the_oldest_notes_only', () => {
  const known = readResearch(run(2));
  const whole = documentOf(known, 'T', 'en');
  const short = documentOf(known, 'T', 'en', whole.length - 1);
  expect(short.match(/Long answer/g)).toHaveLength(1);
  expect(short).toContain('Left out here');
  expect(short).toContain('Yes. VALIDATED.');
});

test('test_research_files_have_a_document_a_page_and_one_file_for_each_topic', () => {
  const room = { ...run(2), title: 'The best fruit' };
  const files = roomFiles(room);
  expect(Object.keys(files)).toEqual(['research.md', 'research.html', 'Q-001.md', 'Q-003.md', 'room.json']);
  expect(files['Q-001.md']).toMatch(/^# Q-001: Apples[\s\S]*### Brief/);
  expect(roomToMarkdown(room)).toMatch(/^# The best fruit\n\nVersion 1\.2/);
});

test('test_web_page_links_names_and_has_nothing_active', () => {
  const page = toWebPage('# T\n\n## Rules\n\n- **R-1** (Q-001) See DA-9\n\n### Q-001: Apples\n\nBy R-1. <script>x</script> ![a](https://example.org/p.png) [bad](javascript:x)', 'T <b>', 'en');
  expect(page).toContain('<strong id="R-1">R-1</strong> (<a href="#Q-001">Q-001</a>) See DA-9');
  expect(page).toContain('<h3 id="Q-001">Q-001: Apples</h3>');
  expect(page).toContain('By <a href="#R-1">R-1</a>.');
  expect(page).not.toMatch(/<script|<img|href="javascript|<title>T <b>/);
});

test('test_sections_survive_the_formatting_of_chatbots', () => {
  const parts = readSections('Intro\n**RT-BRIEF**\nA\n```\n## RT-NOTES\n```\n### RT\\-FINDING:\nB');
  expect([...parts]).toEqual([['BRIEF', 'A\n```\n## RT-NOTES\n```'], ['FINDING', 'B']]);
  expect(readItems('- None.')).toEqual([]);
  expect(readItems('Ninguna')).toEqual([]);
  expect(readItems('1. One\n   more\n2. Two')).toEqual(['One\n   more', 'Two']);
  expect(readQueue('1. **Apples**: Are they good?\n2. Q-004 Pears - Are they?')).toEqual([
    { id: null, topic: 'Apples', question: 'Are they good?' }, { id: 'Q-004', topic: 'Pears', question: 'Are they?' },
  ]);
});
