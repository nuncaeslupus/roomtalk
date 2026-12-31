import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import { documentOf } from './research/document.ts';
import { readResearch } from './research/research.ts';
import type { Room, Step } from './room.ts';
import { isWhole, roomTitle, titleOf } from './title.ts';

export const nameOf = (id: ChatbotId): string => CHATBOTS.find((item) => item.id === id)!.name;

export const LETTERS = 'ABCDEFGH';

/** "A = Gemini, B = ChatGPT": the evaluator did not know, the reader should. */
export const authorsOf = (step: Step): string =>
  (step.authors ?? []).map((author, index) => `${LETTERS[index]} = ${nameOf(author)}`).join(', ');

/** The letter that the judge gave to an answer, once there is a judge. */
export function letterOf(room: Room, step: Step): string | null {
  if (room.tool !== 'compare' || step.authors) return null;
  const place = room.steps.find((item) => item.authors)?.authors?.indexOf(step.chatbot) ?? -1;
  return LETTERS[place] ?? null;
}

/** In the order in which they are read: A, B, C. */
export const orderedSteps = (room: Room): Step[] =>
  room.steps.toSorted((a, b) => (letterOf(room, a) ?? 'Z').localeCompare(letterOf(room, b) ?? 'Z'));

/** The title, and the whole question when the title is only its start. */
export const heading = (room: Room): string =>
  isWhole(room.question) ? `# ${titleOf(room.question)}` : `# ${titleOf(room.question)}\n\n${room.question.trim()}`;

export function roomToMarkdown(room: Room): string {
  if (room.tool === 'research') return documentOf(readResearch(room), roomTitle(room), room.language);
  const answers = orderedSteps(room).filter((step) => step.answer !== null);
  const parts = answers.map((step) => {
    const authors = step.authors ? ` (${authorsOf(step)})` : '';
    return `## ${letterOf(room, step) ?? step.turn}. ${nameOf(step.chatbot)}${authors}\n\n${step.answer}`;
  });
  return [heading(room), ...parts].join('\n\n') + '\n';
}
