/**
 * What a research knows, worked out from its answers. The method is research-buddy's; what a program
 * can do better than a chatbot is done here: names of topics and rules, moving a topic from the queue
 * to the tracker, never losing what was written before, versions and history.
 */
import { nameOf, type ChatbotId } from '../../shared/chatbots.ts';
import type { ResearchPart, Room, Said, Step } from '../room.ts';
import { titleOf } from '../title.ts';
import { isEmptyQueue, readItems, readQueue, readSections, type Row } from './sections.ts';

export interface Topic {
  id: string;
  topic: string;
  question: string;
}

export interface Rule {
  id: string;
  text: string;
  status: string;
  force: string;
  tags: string[];
  tier1: string[];
  tier2: string[];
  version: string;
  date: string;
  supersedes: string[];
  supersededBy: string | null;
}

export interface Discarded {
  id: string;
  text: string;
  version: string;
}

/** A topic that is done. */
export interface Finding extends Topic {
  finding: string;
  preflight: string;
  registered: string;
  resolved: string;
  sources: string;
  notes: string;
  opinions: string;
  /** The model and the mode of each second opinion and of the lead, as their sites said. */
  modes: string;
  impact: string;
  version: string;
  date: string;
}

/** Each version of the document: the start, a topic, a change that the user asked for, or the conclusions. */
export interface Change {
  version: string;
  date: string;
  kind: 'start' | 'topic' | 'user' | 'synthesis';
  topic: string | null;
  summary: string;
  journey: string;
  said: string;
  reply: string;
  references: string[];
  rules: string[];
  discarded: string[];
  /** What the automatic checks still found after asking for corrections. */
  problems: string[];
}

export interface Project {
  domain: string;
  deliverable: string;
  goal: string;
  timing: string;
  gate: string;
  tier1: string;
  tier2: string;
  discovery: string;
  rules: string;
  assumptions: string;
}

export interface Research {
  title: string;
  request: string;
  questions: string;
  answers: string;
  project: Project;
  sections: { name: string; purpose: string; texts: string[] }[];
  /** Topics still to do, the most important first. */
  queue: Topic[];
  /** Topics that the user did not want. */
  leftOut: Topic[];
  findings: Finding[];
  rules: Rule[];
  discarded: Discarded[];
  synthesis: string;
  changes: Change[];
  version: string;
  date: string;
}

export const PLAN = 'plan';
export const leadOf = (room: Room): ChatbotId => room.chatbots[0]!;
export const leadChat = (topic: string): string => `${topic}-lead`;
export const guestChat = (topic: string, chatbot: ChatbotId): string => `${topic}-${chatbot}`;

export const topicOfStep = (step: Step): string | null => /^Q-\d+/.exec(step.chat)?.[0] ?? null;

/** The messages of each topic that was started, in order. */
export function startedTopics(room: Room): { id: string; steps: Step[] }[] {
  const topics = new Map<string, Step[]>();
  for (const step of room.steps) {
    const id = topicOfStep(step);
    if (id) topics.set(id, [...(topics.get(id) ?? []), step]);
  }
  return [...topics].map(([id, steps]) => ({ id, steps }));
}

/** "Grok-1: Fast", one line for each second opinion, with "?" where it is not known. Empty when none was seen, as in rooms from before. */
export function modesOf(opinions: Step[], lead?: Step): string {
  if (![...opinions, lead].some((step) => step?.mode)) return '';
  const lines = opinions.map(({ chatbot, mode }) => `- ${nameOf(chatbot)}-1: ${mode ?? '?'}`);
  return [...lines, ...(lead ? [`- ${nameOf(lead.chatbot)}: ${lead.mode ?? '?'}`] : [])].join('\n');
}

const ofLead: (ResearchPart | undefined)[] = ['brief', 'review', 'plan'];

/** What the user and the lead talked about is not a part of the work. */
export const isWork = (step: Step): boolean => step.part !== 'chat';

/** What the user said between a message of the work and the next one. */
export function saidAfter(room: Room, step: Step): Said[] {
  const next = room.steps.slice(room.steps.indexOf(step) + 1).find(isWork);
  return (room.says ?? []).filter(({ turn }) => turn >= step.turn && (!next || turn < next.turn));
}

export const wordsOf = (said: Said[]): string =>
  said.flatMap(({ text, extra }) => [...(extra ?? []), text]).filter(Boolean).join('\n\n');

/** The parts of an answer, with the corrections that came after it in the place of what they correct. */
export function sectionsOf(room: Room, step: Step): Map<string, string> {
  const all = readSections(step.answer ?? '');
  if (!ofLead.includes(step.part)) return all;
  for (const fix of room.steps.slice(room.steps.indexOf(step) + 1)) {
    if (fix.chat !== step.chat || !isWork(fix)) continue;
    if (fix.part !== 'fix') break;
    for (const [name, text] of readSections(fix.answer ?? '')) all.set(name, text);
  }
  return all;
}

/** How many corrections an answer already had. */
export const fixesOf = (room: Room, step: Step): number => {
  const later = room.steps.slice(room.steps.indexOf(step) + 1).filter((item) => item.chat === step.chat && isWork(item));
  const end = later.findIndex((item) => item.part !== 'fix');
  return end < 0 ? later.length : end;
};

const numbered = (prefix: string, count: number): string => `${prefix}-${String(count).padStart(prefix === 'Q' ? 3 : 1, '0')}`;
const sameText = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
const isNone = (text: string | undefined): boolean => !text || readItems(text).length === 0;
export const textOf = (text: string | undefined): string => (isNone(text) ? '' : text!);

/** The new order of the queue. A topic that the lead forgot stays, at the end; a new one gets the next name. */
function updateQueue(queue: Topic[], rows: Row[], given: { count: number }, done: Topic[], keepsMissing = true): Topic[] {
  const next: Topic[] = [];
  for (const row of rows) {
    const known = queue.find((item) => item.id === row.id || (!row.id && sameText(item.topic, row.topic)));
    if (known) {
      if (!next.some((item) => item.id === known.id)) next.push({ ...known, topic: row.topic, question: row.question });
    } else if (!done.some((item) => item.id === row.id || sameText(item.topic, row.topic))) {
      next.push({ id: numbered('Q', ++given.count), topic: row.topic, question: row.question });
    }
  }
  return keepsMissing ? [...next, ...queue.filter((item) => !next.some(({ id }) => id === item.id))] : next;
}

const list = (text = ''): string[] => text.split(/\s+;\s+|;\s*$/).map((item) => item.trim()).filter((item) => !isNone(item));

/** One rule, as asked for: status and force in bold, the text, and lines for its tags and sources. */
export function readRule(item: string): Omit<Rule, 'id' | 'version' | 'date' | 'supersededBy'> {
  const lines: Record<string, string> = {};
  const text = item
    // The lines can also come joined, when a chatbot draws them as one paragraph.
    .replace(/\s+(?=\**(?:Tags|Tier[ -]?[12]|Supersedes)\**\s*:)/gi, '\n')
    .split('\n')
    .filter((line) => {
      const found = /^\s*(?:- )?\**(Tags|Tier[ -]?1|Tier[ -]?2|Supersedes)\**\s*:\**\s*(.*)$/i.exec(line);
      if (found) lines[found[1]!.toLowerCase().replace(/[ -]/g, '')] = found[2]!;
      return !found;
    })
    .join('\n').trim();
  const [, status, force] = /^\**(?:R-\d+\W+)?\**(VALIDATED|PROPOSED)\W+(MUST NOT|MUST|SHOULD NOT|SHOULD|MAY)\b/i.exec(text) ?? [];
  return {
    text: text.replace(/^\**(?:R-\d+\W+)?\**(?:VALIDATED|PROPOSED)\W+(?:MUST NOT|MUST|SHOULD NOT|SHOULD|MAY)\b[\s.:*]*/i, ''),
    status: status?.toUpperCase() ?? 'PROPOSED', force: force?.toUpperCase() ?? 'SHOULD',
    tags: (lines.tags ?? '').split(/[,;]/).map((tag) => tag.trim()).filter((tag) => !isNone(tag)),
    tier1: list(lines.tier1), tier2: list(lines.tier2),
    supersedes: [...(lines.supersedes ?? '').matchAll(/R-\d+/gi)].map(([id]) => id.toUpperCase()),
  };
}

const LABELS: [keyof Project, RegExp][] = [
  ['domain', /^domain$/i], ['deliverable', /^deliverable/i], ['goal', /^final goal|^goal/i], ['timing', /^timing/i], ['gate', /^validation gate/i],
  ['tier1', /^tier[ -]?1/i], ['tier2', /^tier[ -]?2/i], ['discovery', /^discovery/i], ['rules', /^domain rules/i], ['assumptions', /^assumptions/i],
];

export function readProject(text: string | undefined): Project {
  const project: Project = { domain: '', deliverable: '', goal: '', timing: '', gate: '', tier1: '', tier2: '', discovery: '', rules: '', assumptions: '' };
  for (const item of readItems(text)) {
    const [, label = '', value = ''] = /^\**([^:*]+?)\**\s*:\**\s*([\s\S]*)$/.exec(item) ?? [];
    const key = LABELS.find(([, pattern]) => pattern.test(label.trim()))?.[0];
    if (key) project[key] = value.trim();
  }
  return project;
}

/** "#### Name" and its text, for the sections of the result. The page of a chatbot can lower its headings, so the highest ones are the names. */
function readAdditions(text: string | undefined): [string, string][] {
  const found: [string, string[]][] = [];
  const lines = textOf(text).split('\n');
  const highest = Math.min(...lines.map((line) => /^(#{2,6})\s/.exec(line)?.[1]!.length ?? 9));
  for (const line of lines) {
    const [, marks, title] = /^(#{2,6})\s+(.+?)\s*$/.exec(line) ?? [];
    const name = marks?.length === highest ? title!.replace(/\*\*/g, '') : undefined;
    if (name) found.push([name, []]);
    else found.at(-1)?.[1].push(line);
  }
  return found.map(([name, lines]): [string, string] => [name, lines.join('\n').trim()]).filter(([, added]) => !isNone(added));
}

const firstSentence = (text: string): string => (/^[\s\S]{20,300}?[.!?](?=\s|$)/.exec(text)?.[0] ?? text.slice(0, 300)).replace(/^#+\s*/, '').trim();
const dayOf = (step: Step): string => (step.endedAt ?? step.startedAt).slice(0, 10);

/** `until`: as it was before that message. */
export function readResearch(room: Room, until?: Step): Research {
  const given = { count: 0 };
  const research: Research = {
    title: titleOf(room.question), request: room.question.trim(), questions: '', answers: '', project: readProject(''), sections: [], queue: [], leftOut: [], findings: [],
    rules: [], discarded: [], synthesis: '', changes: [], version: '0', date: room.createdAt.slice(0, 10),
  };
  let minor = -1;

  const change = (step: Step, kind: Change['kind'], sections: Map<string, string>, more: Partial<Change> = {}): Change => {
    const made: Change = {
      version: `1.${++minor}`, date: dayOf(step), kind, topic: topicOfStep(step), summary: sections.get('SUMMARY') ?? '', journey: textOf(sections.get('JOURNEY')),
      said: '', reply: '', references: [], rules: [], discarded: [], problems: [], ...more,
    };
    const used = new Set(research.changes.flatMap(({ references }) => references));
    made.references = [...new Set(readItems(sections.get('REFERENCES')))].filter((item) => !used.has(item));
    research.changes.push(made);
    Object.assign(research, { version: made.version, date: made.date });
    return made;
  };
  /** The rules, alternatives and sections that an answer adds. */
  const add = (sections: Map<string, string>, made: Change): void => {
    for (const item of readItems(sections.get('RULES'))) {
      const id = numbered('R', research.rules.length + 1);
      const rule = readRule(item);
      for (const old of research.rules) if (rule.supersedes.includes(old.id)) old.supersededBy = id;
      research.rules.push({ id, ...rule, version: made.version, date: made.date, supersededBy: null });
      made.rules.push(id);
    }
    for (const item of readItems(sections.get('DISCARDED'))) {
      const id = numbered('DA', research.discarded.length + 1);
      research.discarded.push({ id, text: item.replace(/^\**DA-\d+\W+/, ''), version: made.version });
      made.discarded.push(id);
    }
    for (const [name, text] of readAdditions(sections.get('SECTIONS'))) {
      let section = research.sections.find((item) => sameText(item.name, name));
      if (!section) research.sections.push((section = { name, purpose: '', texts: [] }));
      section.texts.push(text);
    }
  };

  /** What the user left out before this message. */
  const leaveOut = (turn: number): void => {
    const out = (room.leftOut ?? []).filter((item) => item.turn < turn).map(({ id }) => id);
    research.leftOut.push(...research.queue.filter(({ id }) => out.includes(id)));
    research.queue = research.queue.filter(({ id }) => !out.includes(id));
  };
  /** The lead can still name them, because its chat had them. */
  const rowsOf = (sections: Map<string, string>): Row[] => readQueue(sections.get('QUEUE')).filter(({ id }) => !research.leftOut.some((item) => item.id === id));

  for (const step of room.steps) {
    leaveOut(step.turn);
    if (step === until) break;
    if (step.answer === null) continue;
    const sections = sectionsOf(room, step);
    if (step.part === 'intake') {
      research.questions = textOf(sections.get('QUESTIONS'));
      research.answers = wordsOf(saidAfter(room, step));
    } else if (step.part === 'plan') {
      research.title = sections.get('TITLE')?.split('\n')[0]?.replace(/^[#*\s"“«]+|[*\s"”».]+$/g, '').slice(0, 120) || research.title;
      research.project = readProject(sections.get('PROJECT'));
      research.project.domain ||= firstSentence(textOf(sections.get('PROJECT')) || room.question).replace(/\n/g, ' ');
      research.sections = readItems(sections.get('SECTIONS')).map((item) => {
        const [, name = item, purpose = ''] = /^\**([^:*]+?)\**\s*:\**\s*([\s\S]*)$/.exec(item) ?? [];
        return { name: name.trim(), purpose: purpose.trim(), texts: [] };
      });
      research.queue = updateQueue([], readQueue(sections.get('QUEUE')), given, []);
      // The question of the user is a topic too.
      if (!research.queue.length) research.queue = [{ id: numbered('Q', ++given.count), topic: research.title, question: room.question.trim() }];
      change(step, 'start', sections);
    } else if (step.part === 'review') {
      const id = topicOfStep(step)!;
      const topic = research.queue.find((item) => item.id === id) ?? { id, topic: id, question: '' };
      const brief = room.steps.find((item) => item.chat === step.chat && item.part === 'brief');
      const before = brief ? sectionsOf(room, brief) : new Map<string, string>();
      const notes = sections.get('NOTES') || (sections.size ? '' : step.answer);
      const finding = sections.get('FINDING') || firstSentence(notes);
      const inTopic = room.steps.filter((item) => item.chat === step.chat && item.turn < step.turn && isWork(item));
      const made = change(step, 'topic', sections, { said: wordsOf(inTopic.flatMap((item) => saidAfter(room, item))) });
      made.summary ||= finding;
      research.findings.push({
        ...topic, finding, notes, preflight: textOf(before.get('PREFLIGHT')), registered: textOf(before.get('HYPOTHESES')), resolved: textOf(sections.get('HYPOTHESES')),
        sources: textOf(sections.get('SOURCES')), opinions: textOf(sections.get('OPINIONS')), modes: modesOf(room.steps.filter((item) => item.part === 'opinion' && topicOfStep(item) === id), step), impact: textOf(sections.get('IMPACT')), version: made.version, date: made.date,
      });
      research.queue = updateQueue(research.queue.filter((item) => item.id !== id), rowsOf(sections), given, research.findings);
      add(sections, made);
    } else if (step.part === 'direct') {
      const before = room.steps.slice(0, room.steps.indexOf(step)).findLast(isWork)!;
      const reply = sections.get('REPLY') || (sections.size ? '' : step.answer);
      const made = change(step, 'user', sections, { said: wordsOf(saidAfter(room, before)), reply });
      made.summary ||= firstSentence(reply);
      // Only the user can drop a topic, and an answer without a table changes nothing.
      const rows = rowsOf(sections);
      if (rows.length || isEmptyQueue(sections.get('QUEUE'))) research.queue = updateQueue(research.queue, rows, given, research.findings, false);
      add(sections, made);
    } else if (step.part === 'synthesis') {
      research.synthesis = sections.get('SYNTHESIS') || step.answer;
      change(step, 'synthesis', sections, { summary: '' });
    }
  }
  if (!until) leaveOut(Infinity);
  return research;
}
