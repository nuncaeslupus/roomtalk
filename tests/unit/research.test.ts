import { describe, expect, test } from 'vitest';
import { roomFiles } from '../../src/core/files.ts';
import { checkBrief, checkPlan, checkReview, checkSource, knownOf } from '../../src/core/research/checks.ts';
import { FRAMEWORK } from '../../src/core/research/framework.ts';
import { readGo, withoutBlocks } from '../../src/core/research/prompts.ts';
import { arsenalName, arsenalOf } from '../../src/core/research/arsenal.ts';
import { readResearch, readRule } from '../../src/core/research/research.ts';
import { reportOf, reportParts, topicParts } from '../../src/core/research/report.ts';
import { readItems, readQueue, readSections } from '../../src/core/research/sections.ts';
import { documentOf, sourceName, sourceOf } from '../../src/core/research/source.ts';
import { NO_MAXIMUM, type Room } from '../../src/core/room.ts';
import type { NextMessage } from '../../src/core/tools/types.ts';
import { TOOLS } from '../../src/core/tools/index.ts';
import { allProblems, problemsOf, takesWords } from '../../src/core/tools/research.ts';
import { ROOM_LANGUAGES } from '../../src/core/languages/index.ts';
import { BRIEF, fullRun, goodAnswer, PLAN, playResearch, researchRoom, reviewOf } from './research-room.ts';

const run = (rounds = 2): Room => playResearch(researchRoom({ rounds })).room;
const partsOf = (room: Room): string[] => room.steps.map((step) => `${step.chatbot} ${step.chat} ${step.part}`);
const LEAD = 'chatgpt';

describe('order', () => {
  test('test_research_order_of_messages_and_a_new_chat_for_each_topic', () => {
    expect(partsOf(run())).toEqual([
      'chatgpt plan plan',
      'chatgpt Q-001-lead brief', 'chatgpt Q-001-lead study', 'gemini Q-001-gemini opinion', 'claude Q-001-claude opinion', 'chatgpt Q-001-lead review',
      'chatgpt Q-003-lead brief', 'chatgpt Q-003-lead study', 'gemini Q-003-gemini opinion', 'claude Q-003-claude opinion', 'chatgpt Q-003-lead review',
      'chatgpt end-11 synthesis',
    ]);
  });

  test('test_research_lead_asks_first_and_the_answers_reach_the_plan', () => {
    const { room, stops } = playResearch(researchRoom({ asksFirst: true, rounds: 1 }), [{ text: 'Fresh, for adults.', extra: ['**User:** also cheap'] }]);
    expect(stops).toEqual(['questions', 'done']);
    expect(room.steps[1]!.sent).toMatch(/Fresh or dried\?[\s\S]*also cheap[\s\S]*Fresh, for adults\./);
    expect(knownOf(room)).toMatchObject({ questions: expect.stringContaining('For whom?'), answers: '**User:** also cheap\n\nFresh, for adults.' });
    // A clear request starts at once.
    const clear = playResearch(researchRoom({ asksFirst: true, rounds: 1 }), [], (now, part) => (part === 'intake' ? '## RT-QUESTIONS\nNone' : goodAnswer(now, part)));
    expect(clear.stops).toEqual(['done']);
  });

  test('test_research_stops_after_the_plan_and_each_topic_when_asked', () => {
    const { room, stops } = playResearch(researchRoom({ stopsEach: true }), [{}, {}, {}]);
    expect(stops).toEqual(['review', 'review', 'review', 'done']);
    // Without words nothing else is sent.
    expect(room.steps.every((step) => step.part !== 'direct')).toBe(true);
  });

  test('test_research_talk_waits_for_the_user_and_then_goes_to_the_document', () => {
    const { room, stops } = playResearch(researchRoom({ stopsEach: true, rounds: 1 }), [{}, { kind: 'chat', text: 'And figs?' }, { kind: 'chat', text: 'Sure?' }, {}]);
    expect(stops).toEqual(['review', 'review', 'review', 'review', 'done']);
    expect(partsOf(room).slice(6)).toEqual([`${LEAD} Q-001-lead chat`, `${LEAD} Q-001-lead chat`, `${LEAD} Q-001-lead direct`, `${LEAD} end-9 synthesis`]);
    expect(room.steps[6]!.sent).toMatch(/^And figs\?/);
    expect(room.steps[8]!.sent).toContain('What you two said in this chat');
    expect(knownOf(room).changes.at(-2)).toMatchObject({ kind: 'user', said: 'And figs?\n\nSure?', reply: 'Dates are there now.' });
  });

  test('test_research_words_said_while_it_works_wait_for_the_end_of_the_topic', () => {
    const { room } = playResearch(researchRoom({ rounds: 1 }));
    const at = (count: number): Room => ({ ...room, steps: room.steps.slice(0, count) });
    // plan, brief, study, two opinions, review.
    expect([1, 2, 3, 5, 6].map((count) => takesWords(at(count)))).toEqual([true, false, false, false, true]);
    const after = (stopsEach: boolean): unknown => {
      const says = [{ turn: 6, kind: 'go' as const, waited: true, text: 'Dates too', extra: [] }];
      const { room: told } = playResearch({ ...at(6), stopsEach, says }, [], goodAnswer, 7);
      expect(told.steps.at(-1)!.part).toBe('direct');
      return TOOLS.research.next(told);
    };
    expect(after(true)).toBe('review');
    expect(after(false)).toHaveLength(1);
  });

  test('test_research_without_a_maximum_says_so_and_ends_when_no_topic_is_left', () => {
    const { room, stops } = playResearch(researchRoom({ rounds: NO_MAXIMUM }));
    expect(stops).toEqual(['done']);
    expect(room.steps[0]!.sent).toContain('There is no maximum of topics');
    expect(room.steps.find((step) => step.part === 'review')!.sent).toContain('The user set no maximum');
  });

  test('test_research_topics_left_out_do_not_come_back', () => {
    const room = run(1);
    const turn = room.steps.at(-1)!.turn;
    const without: Room = { ...room, limits: { ...room.limits, rounds: 3 }, leftOut: [{ id: 'Q-002', turn }] };
    expect(readResearch(without).queue.map(({ topic }) => topic)).toEqual(['Figs']);
    // The lead names Pears again with its old ID.
    const { room: over } = playResearch({ ...without, says: [{ turn, kind: 'go', text: 'Go on', extra: [] }] });
    expect(over.steps.find((step) => step.part === 'direct')!.sent).toContain('The user left these topics out. Do not propose them again, also not with another name, unless the user asks for them: Pears.');
    expect(readResearch(over).findings.map(({ topic }) => topic)).toEqual(['Apples', 'Dates', 'Figs']);
  });

  test('test_research_a_row_of_dashes_is_an_empty_list_and_not_a_topic', () => {
    const empty = '| ID | Topic | Objective / Key Question |\n|---|---|---|\n| — | — | Nothing is left: all the topics are closed. |';
    expect(readQueue(empty)).toEqual([]);
    const room = run(1);
    const says = [{ turn: room.steps.at(-1)!.turn, kind: 'go' as const, text: 'They are done', extra: [] }];
    const { room: over } = playResearch({ ...room, limits: { ...room.limits, rounds: 3 }, says }, [], (now, part) => (part === 'direct' ? `## RT-REPLY\nYes.\n## RT-QUEUE\n${empty}` : goodAnswer(now, part)));
    expect(readResearch(over).queue).toEqual([]);
    expect(over.steps.at(-1)!.part).toBe('synthesis');
    expect(over.steps.filter((step) => step.part === 'brief')).toHaveLength(1);
  });

  test('test_research_talk_starts_a_topic_that_the_user_asked_for', () => {
    expect(readGo('It starts now.\n\n## RT\\-GO\n- Q-004 Final review')).toEqual({ text: 'It starts now.', topics: ['Q-004 Final review'] });
    expect(readGo('Figs are sweeter.')).toEqual({ text: 'Figs are sweeter.', topics: [] });
    expect(readGo('No.\n## RT-GO\nNone').topics).toEqual([]);
    const room = run(1);
    const says = [{ turn: room.steps.at(-1)!.turn, kind: 'chat' as const, text: 'Do Pears', extra: [] }];
    expect((TOOLS.research.next({ ...room, says }) as { text: string }[])[0]!.text).toContain('Topics still to research: Q-003 Figs; Q-002 Pears');
  });

  test('test_report_topics_by_themselves_and_sources_in_the_order_of_the_topics', () => {
    const known = knownOf(run());
    const parts = reportParts(known, sourceOf(known, 'en'), 'en');
    const topics = topicParts(parts.find(({ name }) => name === 'Session Notes')!);
    expect(topics.map(({ id, title }) => `${id} ${title}`)).toEqual(known.findings.map(({ id, topic }) => `${id} ${topic}`));
    const sources = parts.find(({ name }) => name === 'References')!.contents.map(({ title }) => title).filter((title) => title.startsWith('Topic'));
    expect(sources).toEqual(known.findings.map(({ topic }, index) => `Topic ${index + 1}: ${topic}`));
  });

  test('test_research_talk_in_the_middle_of_a_topic_reaches_its_review', () => {
    const start = run(1);
    // Asked while the others answered.
    const middle: Room = { ...start, steps: start.steps.slice(0, 4), says: [{ turn: 4, kind: 'chat', text: 'Only red ones', extra: [] }] };
    const { room } = playResearch(middle, [{ text: 'And cheap' }]);
    expect(partsOf(room).slice(4)).toEqual([`${LEAD} Q-001-lead chat`, 'claude Q-001-claude opinion', `${LEAD} Q-001-lead review`, `${LEAD} end-7 synthesis`]);
    expect(room.steps[6]!.sent).toContain('Only red ones\n\nAnd cheap');
  });

  test('test_research_directions_change_the_queue_and_more_topics_follow_the_end', () => {
    const room = fullRun();
    expect(partsOf(room).map((item) => item.split(' ')[2])).toEqual([
      'intake', 'plan', 'brief', 'study', 'opinion', 'opinion', 'review', 'chat', 'direct', 'brief', 'study', 'opinion', 'opinion', 'review', 'synthesis', 'direct', 'brief', 'study', 'opinion', 'opinion', 'review',
    ]);
    // Dates were asked for, so they go first, and what the user dropped is gone.
    expect(room.steps[9]!.chat).toBe('Q-004-lead');
    expect(room.steps.every((step) => allProblems(room, step).length === 0)).toBe(true);
  });

  test('test_research_asks_only_the_chatbots_that_did_not_answer_yet', () => {
    const room = run(1);
    expect(playResearch({ ...room, steps: room.steps.slice(0, 4) }, [], goodAnswer, 5).room.steps[4]!.chat).toBe('Q-001-claude');
    // A room from before had the research of the lead with its brief.
    const old = room.steps.slice(0, 2).map((step) => (step.part === 'brief' ? { ...step, answer: `${step.answer}\n## RT-RESEARCH\nMine.` } : step));
    expect(playResearch({ ...room, steps: old }, [], goodAnswer, 4).room.steps[2]!.part).toBe('opinion');
  });
});

describe('what each one reads', () => {
  test('test_research_others_get_only_the_brief', () => {
    const { steps } = run(1);
    expect(steps[3]!.sent).toContain('Brief about fruit.');
    expect(steps[3]!.sent).not.toMatch(/SECRET-OWN-FINDING|DOCUMENT|RT-/);
    expect(steps[5]!.sent).toContain('---------- Gemini-1 ----------\nOPINION');
  });

  test('test_research_lead_and_document_get_the_mode_of_each_opinion', () => {
    const room = run(1);
    expect(room.steps[5]!.sent).not.toContain('The model and the mode');
    const steps = room.steps.map((step) => (step.part !== 'opinion' ? step : { ...step, mode: step.chatbot === 'gemini' ? 'Flash' : null }));
    const [message] = TOOLS.research.next({ ...room, steps: steps.slice(0, 5) }) as NextMessage[];
    expect(message!.text).toContain('- Gemini-1: Flash\n');
    expect(message!.text).toContain('Claude-1: ?');
    expect(sourceOf(knownOf({ ...room, steps }), 'en')).toMatch(/- Gemini-1: Flash\n[\s\S]*- ChatGPT: \?/);
  });

  test('test_research_lead_gets_the_framework_and_the_whole_document_in_each_topic', () => {
    const long = 'word '.repeat(60_000);
    const { room } = playResearch(researchRoom(), [], (now, part) => goodAnswer(now, part).replace('See Q-001', `${long}See Q-001`));
    const { sent } = room.steps[6]!;
    for (const text of ['weigh the fruit', 'Long answer 1', long.trim(), 'Juice 1', 'https://example.org/1a', 'Fruit 1 is fine.', 'quality 4', 'Study 1b', 'Are pears', 'Buy fruit 1.', 'Fruit 1 changed it.']) expect(sent).toContain(text);
    for (const title of ['Source tiers', 'Queue rules', 'Second-opinion brief', 'Synthesis matrix', 'Common failure modes']) expect(sent).toContain(`## ${title}`);
    // Its record does not repeat what is in the room already.
    expect(withoutBlocks(sent)).not.toContain('Long answer');
    expect(withoutBlocks(room.steps[5]!.sent)).not.toContain('\nOPINION\n');
  });

  test('test_framework_has_no_marks_nor_links_of_the_file', () => {
    expect(FRAMEWORK).not.toMatch(/<!--|\]\(#|Shortcut:/);
    expect(FRAMEWORK).toContain('{{RELEVANT_DISCARDED_ALTERNATIVES}}');
  });
});

describe('what it knows', () => {
  test('test_research_queue_keeps_forgotten_topics_and_names_new_ones', () => {
    const known = readResearch(run(1));
    // The lead forgot Pears, and named Figs as new.
    expect(known.queue.map(({ id, topic }) => `${id} ${topic}`)).toEqual(['Q-003 Figs', 'Q-002 Pears']);
    expect(known.queue[1]!.question).toBe('Are pears | quinces good?');
    // The second topic repeats Figs, which is no longer new.
    expect(readResearch(run()).queue.map(({ id }) => id)).toEqual(['Q-002']);
  });

  test('test_research_rules_are_numbered_and_superseded_never_deleted', () => {
    const { rules, discarded, version, sections } = readResearch(run());
    expect(rules.map(({ id, supersededBy, tier1 }) => [id, supersededBy, tier1.length])).toEqual([['R-1', 'R-2', 2], ['R-2', null, 2]]);
    expect(discarded.map(({ id }) => id)).toEqual(['DA-1', 'DA-2']);
    expect(sections.map(({ name, texts }) => [name, texts.length])).toEqual([['Theory', 0], ['Buying guide', 2]]);
    expect(version).toBe('1.3');
  });

  test('test_rule_is_read_also_when_its_lines_came_joined', () => {
    expect(readRule('**R-7: PROPOSED MUST NOT.** Eat it. Tags: a, b **Tier 1:** One ; Two Tier 2: none Supersedes: R-3')).toMatchObject({
      status: 'PROPOSED', force: 'MUST NOT', text: 'Eat it.', tags: ['a', 'b'], tier1: ['One', 'Two'], tier2: [], supersedes: ['R-3'],
    });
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
});

describe('checks', () => {
  /** A research of one topic whose lead writes one of its answers badly. */
  const bad = (part: string, text: string, fixes: string[] = []): ReturnType<typeof playResearch> =>
    playResearch(researchRoom({ rounds: 1 }), [], (now, asked) => (asked === part ? text : asked === 'fix' ? fixes.shift() ?? 'Sorry.' : goodAnswer(now, asked)));

  test('test_check_asks_to_correct_and_uses_the_corrected_part', () => {
    const { room, stops } = bad('review', reviewOf(1).replace(' ; Study 1b, B. Author, 2021, Fruit, https://example.org/1b', ''), ['## RT-RULES\n- **PROPOSED SHOULD** Eat it.\n  Tier 1: One']);
    expect(partsOf(room).slice(5, 7)).toEqual([`${LEAD} Q-001-lead review`, `${LEAD} Q-001-lead fix`]);
    expect(room.steps[6]!.sent).toContain('is VALIDATED with 1 Tier-1 sources');
    expect(knownOf(room).rules.map(({ status }) => status)).toEqual(['PROPOSED']);
    // What was right stays.
    expect(knownOf(room).findings[0]!.finding).toBe('Fruit 1 is good. VALIDATED.');
    expect(stops).toEqual(['done']);
  });

  test('test_check_stops_for_the_user_after_two_corrections', () => {
    const { room, stops } = bad('review', 'Just text about fruit.');
    expect(room.steps.filter((step) => step.part === 'fix')).toHaveLength(2);
    expect(stops).toEqual(['review']);
    const known = knownOf(room);
    expect(known.findings[0]).toMatchObject({ notes: 'Just text about fruit.', finding: 'Just text about fruit.' });
    expect(sourceOf(known, 'en')).toContain('Open after asking for corrections:');
    expect(bad('brief', 'No brief').stops).toEqual(['review']);
    expect(bad('plan', 'No plan').stops).toEqual(['review']);
  });

  test('test_checks_find_what_is_missing', () => {
    const room = run();
    const change = (index: number, answer: string): [Room, Room['steps'][number]] => {
      const step = { ...room.steps[index]!, answer };
      return [{ ...room, steps: room.steps.with(index, step) }, step];
    };
    expect(problemsOf(room, room.steps[5]!)).toEqual([]);
    expect(checkPlan(...change(0, PLAN.replace('- Tier 1', '- Level 1'))).join()).toContain('no "Tier 1:"');
    const [other, brief] = change(6, BRIEF.replace('Brief about fruit.', 'For {{TOPIC}}\nAlready-rejected approaches:\nNone.'));
    expect(checkBrief(other, brief, readResearch(other, brief))).toEqual([expect.stringContaining('placeholders'), expect.stringContaining('discarded alternatives')]);
    const weak = reviewOf(1).replace('| VALIDATED | Study', '| maybe | Study').replace('Claude-1: quality 5.', '').replace(/(RT-REFERENCES\n- Study 1).*/, '$1');
    expect(checkReview(...change(5, weak), ['Gemini-1', 'Claude-1'])).toEqual([expect.stringContaining('no outcome'), expect.stringContaining('Claude-1'), expect.stringContaining('no address')]);
  });

  test('test_source_check_finds_lost_and_broken_things', () => {
    const [first, second] = [1, 2].map((rounds) => sourceOf(knownOf(run(rounds)), 'en')) as [string, string];
    expect(checkSource(second, null)).toEqual([]);
    expect(checkSource(second.replace('<a id="r-1"></a>', ''), null).join()).toMatch(/R-1 has no place[\s\S]*link to R-1/);
    expect(checkSource(second.replace('Fruit 1 is good', 'Fruit 1 is bad'), first.replace(/<!-- @anchor: synthesis[\s\S]*/, '')).join()).toContain('tracker was lost or changed');
  });
});

describe('files', () => {
  test('test_research_files_with_every_part', () => {
    const files = roomFiles(run());
    expect(Object.keys(files)).toEqual(['research-source.md', 'report.html', 'Q-001.md', 'Q-003.md', 'room.json']);
    expect(files['Q-001.md']).toMatch(/^# Q-001: Apples[\s\S]*### Brief/);
  });

  test('test_source_is_a_file_of_research_buddy', () => {
    const known = knownOf(run());
    const source = sourceOf(known, 'es');
    expect(sourceName(known)).toBe('the-best-fruit_v1.3-source.md');
    expect(source).toMatch(/^---\ndoc_format_version: 2\n/);
    expect(source).toContain('agent_state: ready');
    expect(documentOf(source)).not.toMatch(/\{\{(title|date|project|queue|Why|What)/);
    // The marks in the code of a chatbot are not ours.
    expect(source.match(/<!-- @end: sessions -->/g)).toHaveLength(1);
    expect(documentOf(source)).not.toMatch(/<!-- @|<a id="|\]\(#/);
  });

  test('test_report_has_everything_and_nothing_active_of_the_chatbots', () => {
    const known = knownOf(run(1));
    const source = sourceOf(known, 'es');
    const titles = reportParts(known, source, 'es').map(({ title }) => title);
    expect(titles.slice(0, 5)).toEqual(['Resumen', 'Síntesis', 'Especificación del proyecto', 'Buying guide', 'Cola de investigación']);
    const page = reportOf(known, source, 'es');
    for (const text of ['Qué falta', 'Are pears', '<a id="q-001"></a>', '<a href="#r-1">R-1</a>', 'Juice 1', '&lt;script&gt;alert(1)']) expect(page).toContain(text);
    expect(page.slice(page.indexOf('<body>'), page.lastIndexOf('<script>'))).not.toMatch(/<script>alert|<img|Block format|<!-- @/);
    expect(page).toContain("default-src 'none'");
    // Before the conclusions, their place is not shown.
    expect(reportParts(knownOf({ ...run(1), steps: run(1).steps.slice(0, 5) }), source, 'en').some(({ title }) => title === 'Deliverable Synthesis')).toBe(false);
  });
});

test.each(ROOM_LANGUAGES.filter((language) => language !== 'en'))('test_report_says_the_words_of_the_method_in_%s', (language) => {
  const known = knownOf(fullRun());
  const source = sourceOf(known, language);
  const text = reportParts(known, source, language).map(({ body }) => body).join('\n').replace(/<[^>]+>/g, '');
  expect(text).not.toMatch(/VALIDATED|SUPERSEDED|SHOULD|PASS|Rationale|Rejected in|Superseded by|Tier \d|Project (setup|init)|Structure defined|researched|Directions of|Rules adopted|Sources added|No summary|The (findings|user)|Anonymous|Hypothesis|Evidence|Disposition|\{\w+\}/);
  // The source stays as the chatbots and research-buddy read it.
  for (const word of ['status: VALIDATED', 'force: SHOULD', 'Rejected in: v1.1', 'Project setup completed in session zero.']) expect(source).toContain(word);
});

test('test_sections_with_lower_headings_fill_the_report_and_empty_ones_leave_it', () => {
  const room = fullRun();
  const withSections = { ...room, steps: room.steps.map((step) => {
    if (step.part === 'plan') return { ...step, answer: step.answer!.replace(/(## RT-SECTIONS\n)[\s\S]*?(?=\n## RT-)/, '$1- Theory: what is known.\n- Costs: what it costs.') };
    if (step.part === 'review') return { ...step, answer: step.answer!.replace(/(## RT-SECTIONS\n)[\s\S]*?(?=\n## RT-)/, '$1##### Theory\n\nFruit is good.\n\n###### Detail\n\nVery good.') };
    return step;
  }) };
  const known = knownOf(withSections);
  expect(known.sections.map(({ name }) => name)).toEqual(['Theory', 'Costs']);
  expect(known.sections[0]!.texts[0]).toBe('Fruit is good.\n\n###### Detail\n\nVery good.');
  const titles = (synthesis: string): string[] => reportParts({ ...known, synthesis }, sourceOf({ ...known, synthesis }, 'en'), 'en').map(({ title }) => title);
  expect(titles('')).toEqual(expect.arrayContaining(['Theory', 'Costs']));
  expect(titles('Eat fruit.')).toContain('Theory');
  expect(titles('Eat fruit.')).not.toContain('Costs');
});

test('test_file_for_claude_arsenal_has_the_guide_and_all_of_the_research', () => {
  const known = knownOf(fullRun());
  const text = arsenalOf(known, sourceOf(known, 'en'));
  expect(arsenalName(known)).toMatch(/-claude-arsenal\.md$/);
  expect(text).toContain(`/explore-idea import docs/research/${arsenalName(known)}`);
  expect(text).toContain('claude-arsenal 5.75');
  expect(text).toContain('Long answer 1');
  expect(text).not.toContain('<!-- @');
});
