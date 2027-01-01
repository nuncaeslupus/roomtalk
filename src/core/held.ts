import type { ChatbotId } from '../shared/chatbots.ts';
import { isOut } from './research/guests.ts';
import { startedTopics } from './research/research.ts';
import type { PauseReason, Room, Step } from './room.ts';

/** Without those that the user removed, who keep nobody waiting. */
export const chatbotsOf = (room: Room): ChatbotId[] => {
  const topic = room.guests && startedTopics(room).at(-1)?.id;
  return [...room.chatbots.filter((id) => !isOut(room, topic, id)), ...(room.evaluator ? [room.evaluator] : [])];
};

/** Chatbots that need the user first: any other room would only stop at the same place. */
export function heldChatbots(rooms: Room[], warned: ChatbotId[]): Set<ChatbotId> {
  const reasons: (PauseReason | null)[] = ['login', 'limit', 'day-limit', 'human-check', 'warning'];
  const steps = rooms.filter((room) => room.status === 'paused').flatMap((room) => room.steps);
  return new Set([...warned, ...steps.filter((step) => reasons.includes(step.problem)).map((step) => step.chatbot)]);
}

/** Chatbots that are answering a room now. */
export const busyChatbots = (rooms: Room[]): ChatbotId[] =>
  rooms.filter((room) => room.status === 'running').flatMap((room) => room.steps.filter((step) => step.phase !== 'answered' && !step.queued).map((step) => step.chatbot));

/** The chatbot that keeps a waiting room from starting, if there is one. */
export const heldBy = (room: Room, held: Set<ChatbotId>): ChatbotId | undefined =>
  room.status === 'waiting' ? chatbotsOf(room).find((id) => held.has(id)) : undefined;

/** Chatbots whose usage limit ends in a moment. */
export const limitedChatbots = (rooms: Room[], now: number): ChatbotId[] =>
  rooms.filter((room) => room.status === 'running' || room.status === 'waiting').flatMap((room) => room.steps.filter((step) => isLimited(step, now)).map((step) => step.chatbot));

export const isLimited = (step: Step, now = Date.now()): boolean => step.queued === true && (step.limitedUntil ?? 0) > now;
