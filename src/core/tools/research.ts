import { nameOf } from '../export.ts';
import { documentOf } from '../research/document.ts';
import { briefPrompt, opinionPrompt, plainBrief, planPrompt, reviewPrompt, synthesisPrompt, withoutBlocks } from '../research/prompts.ts';
import { endChat, guestChat, leadChat, leadOf, PLAN, readResearch, startedTopics } from '../research/research.ts';
import { readSections } from '../research/sections.ts';
import type { Room } from '../room.ts';
import { titleOf } from '../title.ts';
import { withoutPictures } from './pictures.ts';
import type { NextMessage, Tool } from './types.ts';

/** About 15 000 tokens: Gemini without a plan keeps 32 000 in mind, and its answer and its sources need room too. */
const DOCUMENT_MAX = 60_000;
/** Longer answers of the others are cut, so that a review of several of them still fits. */
const OPINION_MAX = 40_000;

const cut = (text: string): string => (text.length > OPINION_MAX ? `${text.slice(0, OPINION_MAX)}\n[The rest was cut for length]` : text);

/** Topic by topic: the lead writes a brief and its own answer, the others answer the brief, and the lead judges it all. Each topic has new chats. */
export const research: Tool = {
  next(room) {
    const lead = leadOf(room);
    const message = (chat: string, text: string, round: number, chatbot = lead): NextMessage => ({ chat, chatbot, text, round });
    if (room.steps.length === 0) return [message(PLAN, planPrompt(room.question, room.limits.rounds), 0)];

    const known = readResearch(room);
    const document = (): string => documentOf(known, known.title ?? titleOf(room.question), room.language, DOCUMENT_MAX);
    const started = startedTopics(room);
    const last = started.at(-1);
    if (last && !known.findings.some(({ id }) => id === last.id)) {
      const topic = known.queue.find(({ id }) => id === last.id) ?? { id: last.id, topic: last.id, question: '' };
      const [own, ...others] = last.steps;
      const waited = room.chatbots.slice(1).filter((chatbot) => !others.some((step) => step.chatbot === chatbot));
      if (waited.length) {
        const brief = readSections(own!.answer ?? '').get('BRIEF') || plainBrief(topic, known.project);
        return waited.map((chatbot) => message(guestChat(topic.id, chatbot), opinionPrompt(brief), started.length, chatbot));
      }
      const opinions = others.map((step) => ({ name: `${nameOf(step.chatbot)}-1`, text: cut(withoutPictures(step.answer || 'It could not answer.')) }));
      return [message(leadChat(topic.id), reviewPrompt(topic, opinions), started.length)];
    }
    const [topic] = known.queue;
    if (topic && started.length < room.limits.rounds) return [message(leadChat(topic.id), briefPrompt(topic, document()), started.length + 1)];
    const end = endChat(started.length);
    return room.steps.some((step) => step.chat === end) ? [] : [message(end, synthesisPrompt(document()), started.length)];
  },
  record: withoutBlocks,
  title: (room: Room) => readResearch(room).title,
};
