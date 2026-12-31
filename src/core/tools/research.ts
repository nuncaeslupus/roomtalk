import { nameOf } from '../../shared/chatbots.ts';
import { checkBrief, checkPlan, checkReview, checkSource, knownOf, opinionNames } from '../research/checks.ts';
import {
  briefPrompt, chatPrompt, directPrompt, fixPrompt, intakePrompt, opinionPrompt, planPrompt, reviewPrompt, studyPrompt, synthesisPrompt, withoutBlocks,
} from '../research/prompts.ts';
import { fixesOf, guestChat, isWork, leadChat, leadOf, PLAN, readResearch, saidAfter, sectionsOf, startedTopics, textOf, topicOfStep, wordsOf } from '../research/research.ts';
import { isOut } from '../research/guests.ts';
import { documentOf, sourceOf } from '../research/source.ts';
import { NO_MAXIMUM, type ResearchPart, type Room, type Step } from '../room.ts';
import { withoutPictures } from './pictures.ts';
import type { NextMessage, Tool } from './types.ts';

const CHAT_TITLE = {
  en: (title: string, topic: number, isGuest: boolean): string => `Title of this chat: ${topic ? `Topic ${topic}` : 'Conclusions'} · ${title}${isGuest ? ' (second opinion)' : ''}`,
  es: (title: string, topic: number, isGuest: boolean): string => `Título de este chat: ${topic ? `Tema ${topic}` : 'Conclusiones'} · ${title}${isGuest ? ' (segunda opinión)' : ''}`,
};

const OPEN_END = '\n\nThe user set no maximum of topics: the research ends when the table in RT-QUEUE is empty. Keep in it only the topics that the question of the user still needs.';

/** How many times the lead is asked to correct one answer. */
const MOST_FIXES = 2;

/** What the checks find in the document after a message, next to the version before. */
function documentProblems(room: Room, step: Step): string[] {
  const next = room.steps.slice(room.steps.indexOf(step) + 1).find((item) => isWork(item) && item.part !== 'fix');
  const before = knownOf(room, step);
  return checkSource(sourceOf(knownOf(room, next), room.language), before.version === '0' ? null : sourceOf(before, room.language));
}

/** The last work of a research. A correction counts as the answer that it corrects. */
export function lastWork(room: Room): Step | undefined {
  const last = room.steps.findLast(isWork);
  return last?.part === 'fix' ? room.steps.slice(0, room.steps.indexOf(last)).findLast((item) => item.chat === last.chat && isWork(item) && item.part !== 'fix') : last;
}

export function problemsOf(room: Room, step: Step): string[] {
  if (step.answer === null) return [];
  if (step.part === 'plan') return checkPlan(room, step);
  if (step.part === 'brief') return checkBrief(room, step, readResearch(room, step));
  return step.part === 'review' ? checkReview(room, step, opinionNames(room, step)) : [];
}

/** What the user says while a research works waits until nothing is in the middle: the plan, a topic, a change or the conclusions. */
export function takesWords(room: Room): boolean {
  const last = lastWork(room);
  if (!last || room.steps.at(-1)!.part === 'chat') return Boolean(last);
  return ['plan', 'review', 'direct', 'synthesis'].includes(last.part!) && !(problemsOf(room, last).length && fixesOf(room, last) < MOST_FIXES);
}

/** All that is wrong after a message: also in the document, which the lead does not write and so cannot correct. */
export const allProblems = (room: Room, step: Step): string[] =>
  [...problemsOf(room, step), ...(step.answer !== null && (step.part === 'review' || step.part === 'direct') ? documentProblems(room, step) : [])];

/** Topic by topic, with the method of research-buddy. The lead has the framework and the whole document in every topic; the others get its brief. */
export const research: Tool = {
  next(room) {
    const lead = leadOf(room);
    const started = startedTopics(room);
    /** The sites name a chat after its first message, and the user looks for it there, also in a phone. */
    const named = (part: ResearchPart, chat: string): string => {
      const place = topicOfStep({ chat } as Step);
      const isNew = !room.steps.some((step) => step.chat === chat) && chat !== PLAN;
      if (!isNew) return '';
      const number = started.findIndex(({ id }) => id === place) + 1 || started.length + 1;
      return `${CHAT_TITLE[room.language](readResearch(room).title, place ? number : 0, part === 'opinion')}\n\n`;
    };
    const message = (part: ResearchPart, chat: string, text: string, chatbot = lead): NextMessage[] => [{ part, chat, chatbot, text: named(part, chat) + text, round: started.length }];
    const end = room.steps.at(-1);
    const last = lastWork(room);
    if (!end || !last) return room.asksFirst ? message('intake', PLAN, intakePrompt(room.question)) : message('plan', PLAN, planPrompt(room.question, null, room.limits.rounds));

    const talkChat = room.steps.findLast((step) => step.part !== 'opinion')!.chat;
    const now = room.says?.find((item) => item.turn === end.turn);
    if (now?.kind === 'chat') return message('chat', talkChat, chatPrompt(now.text));
    // The user talks with the lead, and says when to go on.
    if (end.part === 'chat' && !now) return 'review';

    const said = saidAfter(room, room.steps.findLast(isWork)!);
    const talked = said.some(({ kind, extra }) => kind === 'chat' || extra?.length);
    const document = (): string => documentOf(sourceOf(knownOf(room), room.language));
    /** The next topic, or the conclusions when there is no other for now. */
    const goOn = (): NextMessage[] => {
      const [topic] = readResearch(room).queue;
      if (topic && started.length < room.limits.rounds) return message('brief', leadChat(topic.id), briefPrompt(topic, document())).map((item) => ({ ...item, round: started.length + 1 }));
      return last.part === 'synthesis' ? [] : message('synthesis', `end-${end.turn}`, synthesisPrompt(document()));
    };
    /** The research can stop here for the user, whose words go first to the document. */
    const stopOr = (stops: boolean): NextMessage[] | 'review' => {
      if (!now) return stops ? 'review' : goOn();
      return now.text || talked ? message('direct', talkChat, directPrompt(now.text, talked)) : goOn();
    };

    if (last.part === 'intake') {
      const questions = textOf(sectionsOf(room, last).get('QUESTIONS'));
      if (questions && !now) return 'questions';
      return message('plan', PLAN, planPrompt(room.question, questions || said.length ? { questions, answers: wordsOf(said) } : null, room.limits.rounds));
    }
    if (last.part === 'synthesis') return stopOr(false);
    const problems = problemsOf(room, last);
    if (problems.length && !now && fixesOf(room, last) < MOST_FIXES) return message('fix', last.chat, fixPrompt(problems));
    if (last.part === 'plan' || last.part === 'review' || last.part === 'direct') return stopOr((room.stopsEach === true && (last.part !== 'direct' || room.says?.findLast(({ turn }) => turn < last.turn)?.waited === true)) || allProblems(room, last).length > 0);

    const topic = topicOfStep(last);
    if (!topic) return 'review';
    const steps = started.find(({ id }) => id === topic)!.steps;
    const brief = steps.find((step) => step.part === 'brief')!;
    const text = sectionsOf(room, brief).get('BRIEF');
    // Without a brief nobody else can help: the user has to see it.
    if (!text && !now && last === brief) return 'review';
    const opinions = steps.filter((step) => step.part === 'opinion');
    const guests = room.chatbots.slice(1).filter((chatbot) => !isOut(room, topic, chatbot));
    const waited = guests.filter((chatbot) => !opinions.some((step) => step.chatbot === chatbot));
    const about = readResearch(room).queue.find(({ id }) => id === topic) ?? { id: topic, topic, question: '' };
    // The lead does its own research while the others do theirs. Until 2026-12-31 it came with the brief.
    const isDone = steps.some((step) => step.part === 'study') || sectionsOf(room, brief).has('RESEARCH');
    if (waited.length || !isDone) {
      const sent = opinionPrompt(text ?? `${about.topic}\n\n${about.question}`);
      return [...(isDone ? [] : message('study', brief.chat, studyPrompt(about, guests.length > 0))), ...waited.flatMap((chatbot) => message('opinion', guestChat(topic, chatbot), sent, chatbot))];
    }
    const words = wordsOf(steps.filter(isWork).flatMap((step) => saidAfter(room, step)));
    return message('review', brief.chat, reviewPrompt(about, opinions.map((step) => ({ name: `${nameOf(step.chatbot)}-1`, text: withoutPictures(step.answer || 'It could not answer.') })), words) + (room.limits.rounds >= NO_MAXIMUM ? OPEN_END : ''));
  },
  record: withoutBlocks,
  title: (room) => (room.steps.some((step) => step.part === 'plan') ? readResearch(room).title : null),
};
