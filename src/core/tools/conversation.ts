import { PROMPTS } from '../prompts.ts';
import { roundIsOver, shouldStop } from '../stop.ts';
import type { Tool } from './types.ts';

/** The chatbots answer in turns, each one reading what the other said. */
export const conversation: Tool = {
  next(room) {
    if (roundIsOver(room) && shouldStop(room)) return [];
    const count = room.steps.length;
    const chatbot = room.chatbots[count % room.chatbots.length]!;
    const before = room.steps.at(-1)?.answer ?? '';
    const prompts = PROMPTS[room.language];
    const text =
      count === 0 ? room.question
      : count < room.chatbots.length ? prompts.first(room.question, before)
      : prompts.reply(before);
    return [{ chat: chatbot, chatbot, text, round: Math.floor(count / room.chatbots.length) + 1 }];
  },
};
