import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { Room, Step } from './room.ts';

export const nameOf = (id: ChatbotId): string => CHATBOTS.find((item) => item.id === id)!.name;

const LETTERS = 'ABCDEFGH';

/** "A = Gemini, B = ChatGPT": the evaluator did not know, the reader should. */
export const authorsOf = (step: Step): string =>
  (step.authors ?? []).map((author, index) => `${LETTERS[index]} = ${nameOf(author)}`).join(', ');

export function roomToMarkdown(room: Room): string {
  const answers = room.steps.filter((step) => step.answer !== null);
  const parts = answers.map((step) => {
    const authors = step.authors ? ` (${authorsOf(step)})` : '';
    return `## ${step.turn}. ${nameOf(step.chatbot)}${authors}\n\n${step.answer}`;
  });
  return [`# ${room.question}`, ...parts].join('\n\n') + '\n';
}
