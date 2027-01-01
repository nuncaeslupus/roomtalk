/** What research-buddy's validator checks, and what can be checked in an answer without judging it. Each problem goes back to the lead in words. */
import { readResearch, readRule, sectionsOf, textOf, topicOfStep, type Research } from './research.ts';
import { nameOf } from '../../shared/chatbots.ts';
import type { Room, Step } from '../room.ts';
import { isEmptyQueue, readItems, readQueue } from './sections.ts';

const has = (sections: Map<string, string>, name: string): boolean => Boolean(sections.get(name)?.trim());
const missing = (sections: Map<string, string>, names: string[]): string[] => names.filter((name) => !has(sections, name)).map((name) => `The part RT-${name} is missing.`);
/** Rows of a table, without its heading. */
const rows = (text = ''): string[] => text.split('\n').filter((line) => line.trim().startsWith('|') && !/^[\s|:-]+$/.test(line)).slice(1);

export function checkPlan(room: Room, step: Step): string[] {
  const sections = sectionsOf(room, step);
  const problems = missing(sections, ['TITLE', 'PROJECT', 'QUEUE']);
  if (has(sections, 'QUEUE') && !readQueue(sections.get('QUEUE')).length) problems.push('RT-QUEUE has no topics that can be read: write a table with the columns ID, Topic and Objective / Key Question.');
  for (const label of ['Domain', 'Deliverable type', 'Final goal', 'Validation gate', 'Tier 1', 'Tier 2']) {
    if (has(sections, 'PROJECT') && !new RegExp(`${label}\\**\\s*:`, 'i').test(sections.get('PROJECT')!)) problems.push(`RT-PROJECT has no "${label}:".`);
  }
  return problems;
}

/** The slots of the brief that bring the context of the project, and what fills them. */
const SLOTS: [RegExp, (research: Research) => number, string][] = [
  [/^.*already[- ]rejected.*$/im, (research) => research.discarded.length, 'discarded alternatives'],
  [/^.*related prior research.*$/im, (research) => research.findings.length, 'findings in the tracker'],
  [/^.*active rules.*$/im, (research) => research.rules.length, 'adopted rules'],
];

export function checkBrief(room: Room, step: Step, research: Research): string[] {
  const sections = sectionsOf(room, step);
  const problems = missing(sections, ['HYPOTHESES', 'BRIEF']);
  const brief = sections.get('BRIEF') ?? '';
  if (/\{\{.+?\}\}/.test(brief)) problems.push('RT-BRIEF still has placeholders between {{ }}.');
  for (const [slot, count, name] of SLOTS) {
    const start = slot.exec(brief);
    if (!start || !count(research)) continue;
    const value = brief.slice(start.index + start[0].length).trim().split('\n')[0] ?? '';
    if (/^[-*\s]*(none|ningun[oa])\W*$/i.test(value)) problems.push(`RT-BRIEF says "None" but the document has ${name}: include the relevant ones, or write "None relevant." and the reason.`);
  }
  return problems;
}

export function checkReview(room: Room, step: Step, opinions: string[]): string[] {
  const sections = sectionsOf(room, step);
  const problems = missing(sections, ['FINDING', 'HYPOTHESES', 'SOURCES', 'NOTES', 'OPINIONS', 'IMPACT', 'RULES', 'DISCARDED', 'REFERENCES', 'QUEUE', 'JOURNEY', 'SUMMARY']);
  const outcomes = rows(sections.get('HYPOTHESES'));
  if (has(sections, 'HYPOTHESES') && !outcomes.length) problems.push('RT-HYPOTHESES has no table with the outcome of each hypothesis.');
  for (const line of outcomes) {
    if (!/VALIDATED|PROPOSED|REJECTED/.test(line)) problems.push(`This hypothesis has no outcome (VALIDATED, PROPOSED or REJECTED): ${line.split('|')[1]?.trim()}`);
  }
  for (const name of opinions) if (has(sections, 'OPINIONS') && !sections.get('OPINIONS')!.includes(name)) problems.push(`RT-OPINIONS does not evaluate ${name}.`);
  const references = readItems(sections.get('REFERENCES'));
  if (has(sections, 'REFERENCES') && !references.length) problems.push('RT-REFERENCES has no sources.');
  const bare = references.filter((item) => !/https?:\/\/|\bdoi\b|\b10\.\d{4,}\//i.test(item));
  if (bare.length) problems.push(`These references have no address or DOI: ${bare.map((item) => item.slice(0, 80)).join(' | ')}`);
  for (const item of readItems(sections.get('RULES'))) {
    const rule = readRule(item);
    const name = `"${rule.text.slice(0, 70)}"`;
    if (!/(VALIDATED|PROPOSED)\W+(MUST|SHOULD|MAY)/i.test(item)) problems.push(`The rule ${name} does not start with its status and force.`);
    else if (rule.status === 'VALIDATED' && rule.tier1.length < 2) problems.push(`The rule ${name} is VALIDATED with ${rule.tier1.length} Tier-1 sources in its line "Tier 1:", and it needs at least 2 that are independent.`);
  }
  if (textOf(sections.get('QUEUE')) && !isEmptyQueue(sections.get('QUEUE')) && !readQueue(sections.get('QUEUE')).length) problems.push('RT-QUEUE cannot be read: write a table with the columns ID, Topic and Objective / Key Question, or "None".');
  return problems;
}

export const opinionNames = (room: Room, review: Step): string[] =>
  room.steps.filter((item) => item.part === 'opinion' && topicOfStep(item) === topicOfStep(review)).map((item) => `${nameOf(item.chatbot)}-1`);

/** The research, and what the checks still find in each topic. */
export function knownOf(room: Room, until?: Step): Research {
  const known = readResearch(room, until);
  for (const change of known.changes) {
    const review = change.kind === 'topic' && room.steps.find((step) => step.part === 'review' && topicOfStep(step) === change.topic);
    if (review) change.problems = checkReview(room, review, opinionNames(room, review));
  }
  return known;
}

/** The structure of the document, as the validator of research-buddy looks at it. `prior` is the version before. */
export function checkSource(source: string, prior: string | null): string[] {
  const problems: string[] = [];
  const outside = (text: string): string => text.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[ \t]*$/gm, '').replace(/`[^`\n]+`/g, '');
  const body = outside(source);
  const all = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((match) => match[1]!);
  const twice = (names: string[]): string[] => names.filter((name, index) => names.indexOf(name) !== index);

  const opened = all(body, /^<!-- @anchor: (\S+) -->/gm);
  const closed = all(body, /^<!-- @end: (\S+) -->/gm);
  if (opened.toSorted().join() !== closed.toSorted().join() || twice(opened).length) problems.push('The sections of the document are not all opened and closed once.');
  const entries = all(body, /^<!-- @(?:rule|da|session): (\S+) -->/gm);
  const targets = new Set(all(body, /<a id="([^"]+)"><\/a>/g));
  for (const id of twice(entries)) problems.push(`${id} appears twice.`);
  for (const id of entries) if (!targets.has(id.toLowerCase())) problems.push(`${id} has no place to link to.`);
  for (const id of all(body, /\]\(#((?:q|r|da)-\d+)\)/g)) if (!targets.has(id)) problems.push(`There is a link to ${id.toUpperCase()}, which does not exist.`);

  const part = (text: string, name: string): string => {
    // The framework also names them, before.
    const start = text.lastIndexOf(`<!-- @anchor: ${name} -->`);
    return text.slice(start, text.indexOf(`<!-- @end: ${name} -->`, start));
  };
  const ids = (text: string, name: string): string[] => all(part(text, name), /^\| ([QT]-\d+) \|/gm);
  const waiting = ids(body, 'queue');
  const done = ids(body, 'tracker');
  for (const id of twice([...waiting, ...done])) problems.push(`${id} is twice in the queue and the tracker.`);
  const version = /^version: "(.+)"$/m.exec(source)?.[1];
  if (!new RegExp(`^### v${version?.replace('.', '\\.')}:`).test(part(body, 'changelog').slice(part(body, 'changelog').indexOf('### ')))) problems.push('The changelog does not start with the current version.');

  if (prior) {
    // Everything that only grows: each line that was there has to be there.
    for (const name of ['tracker', 'discarded', 'sessions', 'references', 'changelog', 'journey']) {
      const now = new Set(part(source, name).split('\n').map(plain));
      const lost = part(prior, name).split('\n').map(plain).filter((line) => line && !now.has(line));
      if (lost.length) problems.push(`Something of the section ${name} was lost or changed: ${lost[0]!.slice(0, 100)}`);
    }
    for (const id of all(outside(prior), /^<!-- @(?:rule|da|session): (\S+) -->/gm)) if (!entries.includes(id)) problems.push(`${id} was lost.`);
  }
  return problems;
}

/** A name that was plain text becomes a link when its topic is done: that is not a change. */
const plain = (line: string): string => line.replace(/\[([^\]]+)\]\(#[^)]+\)/g, '$1').trim();

