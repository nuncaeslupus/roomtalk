import { CHATBOTS, type ChatbotId } from '../../shared/chatbots.ts';
import { PROMPTS } from '../prompts.ts';
import type { Tool } from './types.ts';

export const EVALUATOR = 'evaluator';

/** Hides who wrote an answer, unless the question itself is about that chatbot. */
export function withoutNames(answer: string, question: string): string {
  return CHATBOTS.filter(({ name }) => !question.toLowerCase().includes(name.toLowerCase())).reduce(
    (text, { name }) => text.replace(new RegExp(`\\b${name}\\b`, 'gi'), '[chatbot]'),
    answer,
  );
}

function shuffled<T>(items: T[]): T[] {
  return items.map((item) => ({ item, place: Math.random() })).sort((a, b) => a.place - b.place).map(({ item }) => item);
}

/** The same question to every chatbot at once, and then to an evaluator that does not know who wrote what. */
export const compare: Tool = {
  next(room) {
    if (room.steps.length === 0) {
      return room.chatbots.map((chatbot) => ({ chat: chatbot, chatbot, text: room.question, round: 1 }));
    }
    if (!room.evaluator || room.steps.some((step) => step.chat === EVALUATOR)) return [];
    const answers = shuffled(room.steps.filter((step) => step.answer));
    if (answers.length < 2) return [];
    return [
      {
        chat: EVALUATOR,
        chatbot: room.evaluator,
        text: PROMPTS[room.language].evaluate(room.question, answers.map((step) => withoutNames(step.answer!, room.question))),
        round: 2,
        authors: answers.map((step): ChatbotId => step.chatbot),
      },
    ];
  },
};
