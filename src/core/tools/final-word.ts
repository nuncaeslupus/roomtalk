import { CHATBOTS, type ChatbotId } from '../../shared/chatbots.ts';
import type { Room, Step } from '../room.ts';
import { withoutPictures } from './pictures.ts';
import type { NextMessage } from './types.ts';

export const EVALUATOR = 'evaluator';

/** Hides who wrote an answer, unless the question itself is about that chatbot. */
function withoutNames(answer: string, question: string): string {
  return CHATBOTS.filter(({ name }) => !question.toLowerCase().includes(name.toLowerCase())).reduce(
    (text, { name }) => text.replace(new RegExp(`\\b${name}\\b`, 'gi'), '[chatbot]'),
    answer,
  );
}

export function shuffled<T>(items: T[]): T[] {
  return items.map((item) => ({ item, place: Math.random() })).sort((a, b) => a.place - b.place).map(({ item }) => item);
}

export const hasFinalWord = (room: Room): boolean => room.steps.some((step) => step.chat === EVALUATOR);

/** The last message of a room, to a new chat that does not know who wrote what. Its letters follow the order of `steps`. */
export function finalWord(room: Room, steps: Step[], write: (question: string, answers: string[]) => string): NextMessage[] {
  const answers = steps.filter((step) => step.answer);
  if (!room.evaluator || hasFinalWord(room) || answers.length < 2) return [];
  return [
    {
      chat: EVALUATOR,
      chatbot: room.evaluator,
      text: write(room.question, answers.map((step) => withoutNames(withoutPictures(step.answer!), room.question))),
      round: Math.max(...steps.map((step) => step.round)) + 1,
      authors: answers.map((step): ChatbotId => step.chatbot),
    },
  ];
}
