import { fill, ROOM_TEXTS, type RoomLanguage } from './languages/index.ts';

const LINE = '----------';
const between = (answer: string): string => `${LINE}\n${answer}\n${LINE}`;
const lettered = (title: string, answers: string[]): string =>
  answers.map((answer, index) => `${title} ${'ABCDEFGH'[index]}\n${between(answer)}`).join('\n\n');

/** What the chatbots are told, in the room's language. The user can read all of it in the chats. */
interface Prompts {
  first(question: string, answer: string): string;
  reply(answer: string): string;
  codeAgain(code: string): string;
  answerAgain(code: string): string;
  evaluate(question: string, answers: string[]): string;
  conclude(question: string, answers: string[]): string;
}

export function promptsIn(language: RoomLanguage): Prompts {
  const say = ROOM_TEXTS[language];
  return {
    first: (question, answer) => fill(say.promptFirst, { question, answer: between(answer) }),
    reply: (answer) => fill(say.promptReply, { answer: between(answer) }),
    codeAgain: (code) => fill(say.promptCodeAgain, { code }),
    answerAgain: (code) => fill(say.promptAnswerAgain, { code }),
    evaluate: (question, answers) => fill(say.promptEvaluate, { question, answers: lettered(say.answer, answers) }),
    conclude: (question, answers) => fill(say.promptConclude, { question, answers: lettered(say.position, answers) }),
  };
}
