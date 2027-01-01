import { heldBy, isLimited } from '../core/held.ts';
import type { PauseReason, Room, Step, ToolId } from '../core/room.ts';
import { nameOf } from '../core/export.ts';
import { leadOf, startedTopics, topicOfStep } from '../core/research/research.ts';
import type { ChatbotId } from '../shared/chatbots.ts';
import { languageTag, t, type MessageKey } from '../shared/i18n.ts';

const PAUSE_TEXT: Record<PauseReason, MessageKey> = {
  login: 'pauseLogin',
  limit: 'pauseLimit',
  'human-check': 'pauseHuman',
  warning: 'pauseWarning',
  unknown: 'pauseUnknown',
  timeout: 'pauseTimeout',
  'no-code': 'pauseNoCode',
  blocked: 'pauseBlocked',
  closed: 'pauseClosed',
  unsure: 'pauseUnsure',
  'no-answer': 'pauseNoAnswer',
  'too-long': 'pauseTooLong',
  'day-limit': 'pauseDayLimit',
  questions: 'researchAsksYou',
  review: 'researchYourTurn',
};

const STATUS_TEXT: Record<Room['status'], MessageKey> = {
  waiting: 'roomWaiting',
  running: 'roomRunning',
  paused: 'roomPaused',
  done: 'roomDone',
  stopped: 'roomStopped',
};

const TOOL_TEXT: Record<ToolId, MessageKey> = { compare: 'toolCompare', conversation: 'toolConversation', research: 'toolResearch' };

export const toolText = (tool: ToolId): string => t(TOOL_TEXT[tool]);
export const toolName = (room: Room): string => toolText(room.tool);

/** A research that stopped for its user, with nothing wrong. */
export const isForUser = (room: Room): boolean => room.status === 'paused' && (room.pauseReason === 'questions' || room.pauseReason === 'review');

/** The step that explains a pause. */
export const problemStep = (room: Room): Step | undefined => room.steps.find((item) => item.problem !== null) ?? room.steps.at(-1);

/** The short text of the list, which also says who keeps a room waiting. */
export function shortStatus(room: Room, held: Set<ChatbotId>): string {
  const chatbot = heldBy(room, held);
  if (isForUser(room)) return t(PAUSE_TEXT[room.pauseReason!]);
  const problem = room.status === 'paused' && room.steps.find((step) => step.problem !== null);
  if (problem) return t('roomPausedBy', nameOf(problem.chatbot));
  if (room.status === 'stopped' && room.steps.some((step) => step.phase === 'answered')) return t('roomHalf');
  return chatbot ? t('roomHeld', nameOf(chatbot)) : t(STATUS_TEXT[room.status]);
}

/** Who could not answer, in each topic or only in one: the research went on without them. */
function missedTexts(room: Room, topic?: number): string[] {
  const missed = startedTopics(room).map(({ id }, index) => ({
    number: index + 1, names: room.steps.filter((step) => step.part === 'opinion' && step.code === 'blocked' && topicOfStep(step) === id).map(({ chatbot }) => nameOf(chatbot)),
  }));
  return missed.filter(({ number, names }) => names.length && (!topic || number === topic))
    .map(({ number, names }) => t('missedOpinion', new Intl.ListFormat(languageTag()).format(names), String(number)));
}

/** Why a research with nothing wrong does not go on by itself. */
/** `asksExtra`: the lead proposed topics over the maximum, and the user chooses among them. */
export function freeText(room: Room, asksExtra = false): string {
  const lead = nameOf(leadOf(room));
  if (asksExtra) return [...missedTexts(room), t('extraAsk', lead)].join(' ');
  if (room.status !== 'paused') return [...missedTexts(room), t(room.status === 'done' ? 'freeDone' : 'freeStopped')].join(' ');
  if (room.pauseReason === 'questions') return t('freeQuestions', lead);
  const topics = startedTopics(room).length;
  return topics ? [...missedTexts(room, topics), t('freeTopic', String(topics), lead)].join(' ') : t('freePlan', lead);
}

const whenText = (time: number): string => new Intl.DateTimeFormat(languageTag(), { weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(time);

/** Said of a second opinion that waits for its usage limit while the others go on. */
export const limitText = (step: Step | undefined): string | null =>
  step && isLimited(step) ? t('pauseLimitUntil', nameOf(step.chatbot), whenText(step.limitedUntil!)) : null;

/** What happened, and what the user can do about it. */
export function explainPause(room: Room): string {
  const step = problemStep(room);
  if ((room.pauseReason === 'limit' || room.pauseReason === 'day-limit') && room.resumeAt && step) {
    const when = whenText(room.resumeAt);
    return t(room.pauseReason === 'limit' ? 'pauseLimitUntil' : 'pauseDayLimit', nameOf(step.chatbot), when);
  }
  return room.pauseReason ? t(PAUSE_TEXT[room.pauseReason], step ? nameOf(step.chatbot) : '') : '';
}
