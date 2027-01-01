import { nameOf } from '../shared/chatbots.ts';
import { knownOf } from './research/checks.ts';
import { sourceOf } from './research/source.ts';
import type { Room, Step } from './room.ts';
import { isWhole, titleOf } from './title.ts';

export { nameOf };

export const LETTERS = 'ABCDEFGH';

/** "A = Gemini, B = ChatGPT": the evaluator did not know, the reader should. */
export const authorsOf = (step: Step): string =>
  (step.authors ?? []).map((author, index) => `${LETTERS[index]} = ${nameOf(author)}`).join(', ');

/** The letter of an answer for the judge: before its message is written, the one that it will have. */
export function letterOf(room: Room, step: Step): string | null {
  if (room.tool !== 'compare' || step.authors) return null;
  const authors = room.steps.find((item) => item.authors)?.authors ?? (room.evaluator ? room.steps.map((item) => item.chatbot) : []);
  const place = authors.indexOf(step.chatbot);
  return LETTERS[place] ?? null;
}

/** In the order in which they are read: A, B, C. */
export const orderedSteps = (room: Room): Step[] =>
  room.steps.toSorted((a, b) => (letterOf(room, a) ?? 'Z').localeCompare(letterOf(room, b) ?? 'Z'));

/** The title, and the whole question when the title is only its start. */
export const heading = (room: Room): string =>
  isWhole(room.question) ? `# ${titleOf(room.question)}` : `# ${titleOf(room.question)}\n\n${room.question.trim()}`;

export function roomToMarkdown(room: Room): string {
  if (room.tool === 'research') return sourceOf(knownOf(room), room.language);
  const answers = orderedSteps(room).filter((step) => step.answer !== null);
  const parts = answers.map((step) => {
    const authors = step.authors ? ` (${authorsOf(step)})` : '';
    return `## ${letterOf(room, step) ?? step.turn}. ${nameOf(step.chatbot)}${step.mode ? ` · ${step.mode}` : ''}${authors}\n\n${step.answer}`;
  });
  return [heading(room), ...parts].join('\n\n') + '\n';
}
