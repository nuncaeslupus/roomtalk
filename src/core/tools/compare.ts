import { PROMPTS } from '../prompts.ts';
import { finalWord } from './final-word.ts';
import type { Tool } from './types.ts';

/** The same question to every chatbot at once, and then to one that judges the answers. */
export const compare: Tool = {
  next(room) {
    if (room.steps.length === 0) {
      return room.chatbots.map((chatbot) => ({ chat: chatbot, chatbot, text: room.question, round: 1 }));
    }
    return finalWord(room, room.steps, PROMPTS[room.language].evaluate);
  },
};
