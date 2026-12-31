import { promptsIn } from '../prompts.ts';
import { roundIsOver, shouldStop } from '../stop.ts';
import { finalWord, hasFinalWord, shuffled } from './final-word.ts';
import { withoutPictures } from './pictures.ts';
import type { Tool } from './types.ts';

/** The chatbots answer in turns, each one reading what the other said. Then one of them can write the conclusion. */
export const conversation: Tool = {
  next(room) {
    if (hasFinalWord(room)) return [];
    // The last answer of each one already holds what the others convinced it of.
    if (roundIsOver(room) && shouldStop(room)) return finalWord(room, shuffled(room.steps.slice(-room.chatbots.length)), promptsIn(room.language).conclude);
    const count = room.steps.length;
    const chatbot = room.chatbots[count % room.chatbots.length]!;
    const before = withoutPictures(room.steps.at(-1)?.answer ?? '');
    const prompts = promptsIn(room.language);
    const text =
      count === 0 ? room.question
      : count < room.chatbots.length ? prompts.first(room.question, before)
      : prompts.reply(before);
    return [{ chat: chatbot, chatbot, text, round: Math.floor(count / room.chatbots.length) + 1 }];
  },
};
