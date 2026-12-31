/** Who gives second opinions in a research. The user can remove a chatbot, and the marks of the lead say who does not help. */
import { nameOf, type ChatbotId } from '../../shared/chatbots.ts';
import { isAnswered, type Room, type Step } from '../room.ts';
import { leadOf, topicOfStep, type Research } from './research.ts';

/** `drop` and `bring` are for one topic, or for all of them with null. `keep` says no to the proposal of the lead. */
export interface GuestChange {
  chatbot: ChatbotId;
  change: 'drop' | 'bring' | 'keep';
  topic: string | null;
}

/** A mark like this, or less, in this many topics in a row: the lead proposes to go on without that chatbot. */
const LOW = 2;
const IN_A_ROW = 2;

export const isOut = (room: Room, topic: string | undefined, chatbot: ChatbotId): boolean => {
  const guest = room.guests?.[chatbot];
  return guest?.isOff === true || (topic !== undefined && guest?.skips?.includes(topic) === true);
};

/** The messages that nobody has to answer when a chatbot is removed. */
export const droppedSteps = (room: Room, { chatbot, change, topic }: GuestChange): Step[] =>
  change !== 'drop' ? [] : room.steps.filter((step) => step.part === 'opinion' && step.chatbot === chatbot && !isAnswered(step) && (topic === null || topicOfStep(step) === topic));

export function changeGuest(room: Room, order: GuestChange, now = new Date()): Room {
  const { chatbot, change, topic } = order;
  if (room.tool !== 'research' || !room.chatbots.includes(chatbot) || chatbot === leadOf(room)) return room;
  const before = room.guests?.[chatbot] ?? {};
  const others = (before.skips ?? []).filter((id) => id !== topic);
  const next = change === 'drop' ? (topic === null ? { ...before, isOff: true } : { ...before, skips: [...others, topic] })
    // The user wants it: what it did before no longer counts against it.
    : change === 'bring' ? { isOff: topic !== null && before.isOff === true, skips: topic === null ? [] : others, since: now.toISOString() }
    : { ...before, since: now.toISOString() };
  const dropped = droppedSteps(room, order);
  return {
    ...room, guests: { ...room.guests, [chatbot]: next }, steps: room.steps.filter((step) => !dropped.includes(step)),
    // Its number was used in a chat already.
    ...(dropped.length && { lastTurn: Math.max(room.lastTurn ?? 0, ...room.steps.map((step) => step.turn)) }),
  };
}

const MARK = /(?:quality|calidad)[^\d\n]{0,20}([1-5](?:[.,]\d)?)(?!\d)|(?<![\d.,/])([1-5](?:[.,]\d)?)\s*\/\s*5(?![\d/])/i;

/** The mark, from 1 to 5, that the lead gave to each second opinion of a topic. Without one that can be read, there is none. */
export function marksOf(opinions: string, chatbots: ChatbotId[]): Partial<Record<ChatbotId, number>> {
  const marks: Partial<Record<ChatbotId, number>> = {};
  // The scale itself is not a mark.
  const lines = opinions.replace(/\b1\s*(?:-|–|to|a)\s*5\b/g, '').split('\n');
  let about: ChatbotId | undefined;
  for (const line of lines) {
    // One line can speak of several, as "Gemini-1: quality 4. Claude-1: quality 5."
    const names = chatbots.flatMap((id) => { const at = line.indexOf(`${nameOf(id)}-1`); return at < 0 ? [] : [{ id, at }]; }).sort((a, b) => a.at - b.at);
    const starts = names.length > 0 && /^[\s#*|>\-\d.)]*$/.test(line.slice(0, names[0]!.at));
    const pieces = starts ? names.map(({ id, at }, index) => ({ id, text: line.slice(at + nameOf(id).length + 2, names[index + 1]?.at) })) : [{ id: about, text: line }];
    for (const { id, text } of pieces) {
      const found = MARK.exec(text);
      if (id && found) marks[id] ??= Number((found[1] ?? found[2])!.replace(',', '.'));
      about = id;
    }
  }
  return marks;
}

export interface Proposal {
  chatbot: ChatbotId;
  marks: number[];
}

/** Whom the lead would leave out, after its marks. */
export function proposalOf(room: Room, known: Research): Proposal | null {
  const guests = room.chatbots.slice(1);
  const rated = known.findings.map(({ id, opinions }) => ({
    marks: marksOf(opinions, guests), at: room.steps.find((step) => step.part === 'review' && topicOfStep(step) === id)?.endedAt ?? '',
  }));
  for (const chatbot of guests) {
    if (isOut(room, undefined, chatbot)) continue;
    const since = room.guests?.[chatbot]?.since ?? '';
    const last = rated.filter(({ at }) => at > since).flatMap(({ marks }) => marks[chatbot] ?? []).slice(-IN_A_ROW);
    if (last.length === IN_A_ROW && last.every((mark) => mark <= LOW)) return { chatbot, marks: last };
  }
  return null;
}
