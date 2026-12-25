import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { Room } from './room.ts';

export const nameOf = (id: ChatbotId): string => CHATBOTS.find((item) => item.id === id)!.name;

export function roomToMarkdown(room: Room): string {
  const answers = room.steps.filter((step) => step.answer !== null);
  return [`# ${room.question}`, ...answers.map((step) => `## ${step.turn}. ${nameOf(step.chatbot)}\n\n${step.answer}`)].join('\n\n') + '\n';
}
