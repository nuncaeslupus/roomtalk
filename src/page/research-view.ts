/** A research in the page: the document so far, and below it what everyone said about each topic. */
import { nameOf } from '../core/export.ts';
import { documentOf } from '../core/research/document.ts';
import { partOfStep, readResearch, startedTopics, type Part } from '../core/research/research.ts';
import { isActive, type Room, type Step } from '../core/room.ts';
import { roomTitle } from '../core/title.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { element } from './dom.ts';
import { drawMarkdown } from './markdown.ts';

const PART_TEXT: Record<Part, MessageKey> = {
  plan: 'researchPlan', brief: 'researchBrief', opinion: 'researchOpinion', review: 'researchReview', synthesis: 'researchSynthesis',
};

export const stepTitle = (room: Room, step: Step): string => `${nameOf(step.chatbot)} · ${t(PART_TEXT[partOfStep(room, step)])}`;

/** How far it is, in words: "Topic 2 of 5: …". */
export function progressOf(room: Room): string {
  const started = startedTopics(room);
  const last = started.at(-1);
  const { queue, findings } = readResearch(room);
  if (!last) return t('researchPlanning');
  const topic = [...queue, ...findings].find((item) => item.id === last.id);
  // The lead can add topics on the way, so the total can change.
  const total = Math.min(room.limits.rounds, findings.length + queue.length);
  return t('researchTopic', String(started.length), String(Math.max(total, started.length)), topic?.topic ?? last.id);
}

export function drawResearch(room: Room, drawStep: (step: Step) => HTMLElement): HTMLElement[] {
  const known = readResearch(room);
  const topics = startedTopics(room);
  const document: HTMLElement[] = [];
  const said: HTMLElement[] = [];
  if (known.version !== '0') {
    const text = documentOf(known, roomTitle(room), room.language);
    // The title and the version are already in the page.
    const body = text.slice(text.indexOf('\n## '));
    document.push(element('article', 'card yellow document', element('h2', '', t('researchDocument', known.version)), drawMarkdown(body)));
  }
  const ofTopic = new Set(topics.flatMap(({ steps }) => steps));
  const groups = [
    { name: t('researchPlan'), steps: room.steps.filter((step) => partOfStep(room, step) === 'plan') },
    ...topics.map(({ id, steps }) => {
      const topic = [...known.findings, ...known.queue].find((item) => item.id === id);
      return { name: `${id}: ${topic?.topic ?? ''}`, steps };
    }),
    { name: t('researchSynthesis'), steps: room.steps.filter((step) => !ofTopic.has(step) && partOfStep(room, step) === 'synthesis') },
  ];
  for (const { name, steps } of groups) {
    if (steps.length) said.push(element('section', 'topic', element('h2', '', name), ...steps.map(drawStep)));
  }
  // At work, what is happening now is above, the newest first. At the end, the document is what matters.
  return isActive(room) ? [...said.reverse(), ...document] : [...document, ...said];
}
