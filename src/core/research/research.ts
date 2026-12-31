/**
 * What a research knows, worked out from its answers. The method is research-buddy's; what a program
 * can do better than a chatbot is done here: names of topics and rules, moving a topic from the queue
 * to the findings, never losing what was written before, and the history.
 */
import type { ChatbotId } from '../../shared/chatbots.ts';
import type { Room, Step } from '../room.ts';
import { readItems, readQueue, readSections, type Row } from './sections.ts';

export interface Topic {
  id: string;
  topic: string;
  question: string;
}

export interface Entry {
  id: string;
  text: string;
  /** The topic whose research wrote it. */
  from: string;
  supersededBy: string | null;
}

export interface Finding extends Topic {
  finding: string;
  notes: string;
  references: string[];
  summary: string;
  date: string;
}

export interface Research {
  title: string | null;
  project: string;
  /** Topics still to do, the most important first. */
  queue: Topic[];
  findings: Finding[];
  rules: Entry[];
  discarded: Entry[];
  synthesis: string | null;
  version: string;
  date: string;
}

export const PLAN = 'plan';
const END = 'end';
export const leadOf = (room: Room): ChatbotId => room.chatbots[0]!;
export const leadChat = (topic: string): string => `${topic}-lead`;
export const guestChat = (topic: string, chatbot: ChatbotId): string => `${topic}-${chatbot}`;
export const endChat = (topics: number): string => `${END}-${topics}`;

const topicOfStep = (step: Step): string | null => /^Q-\d+/.exec(step.chat)?.[0] ?? null;
const isLead = (step: Step): boolean => step.chat.endsWith('-lead');

/** What a message was for. */
export type Part = 'plan' | 'brief' | 'opinion' | 'review' | 'synthesis';
export function partOfStep(room: Room, step: Step): Part {
  if (step.chat === PLAN) return 'plan';
  if (step.chat.startsWith(END)) return 'synthesis';
  if (!isLead(step)) return 'opinion';
  return room.steps.find((item) => item.chat === step.chat) === step ? 'brief' : 'review';
}

/** The messages of each topic that was started, in order. */
export function startedTopics(room: Room): { id: string; steps: Step[] }[] {
  const topics = new Map<string, Step[]>();
  for (const step of room.steps) {
    const id = topicOfStep(step);
    if (id) topics.set(id, [...(topics.get(id) ?? []), step]);
  }
  return [...topics].map(([id, steps]) => ({ id, steps }));
}

const numbered = (prefix: string, count: number): string => `${prefix}-${String(count).padStart(prefix === 'Q' ? 3 : 1, '0')}`;
const sameText = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The new order of the queue. A topic that the lead forgot stays, at the end; a new one gets the next name. */
function updateQueue(queue: Topic[], rows: Row[], given: { count: number }, done: Topic[]): Topic[] {
  const next: Topic[] = [];
  for (const row of rows) {
    const known = queue.find((item) => item.id === row.id || (!row.id && sameText(item.topic, row.topic)));
    if (known) {
      if (!next.some((item) => item.id === known.id)) next.push({ ...known, topic: row.topic, question: row.question });
    } else if (!done.some((item) => item.id === row.id || sameText(item.topic, row.topic))) {
      next.push({ id: numbered('Q', ++given.count), topic: row.topic, question: row.question });
    }
  }
  return [...next, ...queue.filter((item) => !next.some(({ id }) => id === item.id))];
}

function addEntries(entries: Entry[], prefix: string, text: string | undefined, from: string): Entry[] {
  let all = entries;
  for (const item of readItems(text)) {
    const id = numbered(prefix, all.length + 1);
    // The lead may have given it a name of its own.
    const clean = item.replace(new RegExp(`^\\**${prefix}-\\d+\\**[.:\\s]*`), '');
    const old = [...clean.matchAll(/supersedes:?\s+(R-\d+)/gi)].map((match) => match[1]!.toUpperCase());
    all = [...all.map((entry) => (old.includes(entry.id) ? { ...entry, supersededBy: id } : entry)), { id, text: clean, from, supersededBy: null }];
  }
  return all;
}

const firstSentence = (text: string): string => (/^[\s\S]{20,300}?[.!?](?=\s|$)/.exec(text)?.[0] ?? text.slice(0, 300)).replace(/^#+\s*/, '').trim();

const dayOf = (step: Step): string => (step.endedAt ?? step.startedAt).slice(0, 10);

export function readResearch(room: Room): Research {
  const given = { count: 0 };
  const research: Research = {
    title: null, project: '', queue: [], findings: [], rules: [], discarded: [], synthesis: null, version: '0', date: room.createdAt.slice(0, 10),
  };
  for (const step of room.steps) {
    if (step.answer === null) continue;
    const part = partOfStep(room, step);
    const sections = readSections(step.answer);
    if (part === 'plan') {
      research.title = sections.get('TITLE')?.split('\n')[0]?.replace(/^[#*\s"“«]+|[*\s"”».]+$/g, '').slice(0, 120) || null;
      research.project = sections.get('PROJECT') ?? step.answer;
      research.queue = updateQueue([], readQueue(sections.get('QUEUE')), given, []);
      // The question of the user is a topic too.
      if (!research.queue.length) research.queue = [{ id: numbered('Q', ++given.count), topic: research.title ?? 'The question', question: room.question }];
      Object.assign(research, { version: '1.0', date: dayOf(step) });
    } else if (part === 'review') {
      const id = topicOfStep(step)!;
      const topic = research.queue.find((item) => item.id === id) ?? { id, topic: id, question: '' };
      const notes = sections.get('NOTES') ?? step.answer;
      const finding = sections.get('FINDING') || firstSentence(notes);
      research.findings.push({
        ...topic, finding, notes, references: readItems(sections.get('REFERENCES')), summary: sections.get('SUMMARY') || finding, date: dayOf(step),
      });
      research.queue = updateQueue(research.queue.filter((item) => item.id !== id), readQueue(sections.get('QUEUE')), given, research.findings);
      research.rules = addEntries(research.rules, 'R', sections.get('RULES'), id);
      research.discarded = addEntries(research.discarded, 'DA', sections.get('DISCARDED'), id);
      Object.assign(research, { version: `1.${research.findings.length}`, date: dayOf(step) });
    } else if (part === 'synthesis') research.synthesis = sections.get('SYNTHESIS') ?? step.answer;
  }
  return research;
}

/** How many topics more a finished research takes on when the user asks for it. */
export const MORE_TOPICS = 3;

/** Topics that a finished research left for later. */
export const hasMoreTopics = (room: Room): boolean => room.tool === 'research' && !room.textAway && readResearch(room).queue.length > 0;
