import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { Room, Step } from './room.ts';
import { isWhole, titleOf } from './title.ts';

export const nameOf = (id: ChatbotId): string => CHATBOTS.find((item) => item.id === id)!.name;

export const LETTERS = 'ABCDEFGH';

/** "A = Gemini, B = ChatGPT": the evaluator did not know, the reader should. */
export const authorsOf = (step: Step): string =>
  (step.authors ?? []).map((author, index) => `${LETTERS[index]} = ${nameOf(author)}`).join(', ');

/** The title, and the whole question when the title is only its start. */
export const heading = (room: Room): string =>
  isWhole(room.question) ? `# ${titleOf(room.question)}` : `# ${titleOf(room.question)}\n\n${room.question.trim()}`;

export function roomToMarkdown(room: Room): string {
  const answers = room.steps.filter((step) => step.answer !== null);
  const parts = answers.map((step) => {
    const authors = step.authors ? ` (${authorsOf(step)})` : '';
    return `## ${step.turn}. ${nameOf(step.chatbot)}${authors}\n\n${step.answer}`;
  });
  return [heading(room), ...parts].join('\n\n') + '\n';
}
