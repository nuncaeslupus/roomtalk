import type { ChatbotId } from '../shared/chatbots.ts';
import { newRoomId, type CodeStatus } from './code.ts';
import type { RoomLanguage } from './languages/index.ts';

export type ToolId = 'conversation' | 'compare' | 'research';

/** What a message of a research is for. `fix` asks for corrections, `chat` is the user talking with the lead, and `direct` takes what they said to the document. */
export type ResearchPart = 'intake' | 'plan' | 'brief' | 'study' | 'opinion' | 'review' | 'fix' | 'chat' | 'direct' | 'synthesis';

/** What the user said to the lead of a research. */
export interface Said {
  /** The message after which they said it. */
  turn: number;
  text: string;
  /** `chat`: only talk, and the research waits. `go`: the research goes on with it. */
  kind: 'chat' | 'go';
  /** What was written directly in the chat of the lead meanwhile: null until it is read, and `unread` if it could not be. */
  extra: string[] | null;
  unread?: boolean;
  /** Said while it worked, and sent at the end of the topic: the research goes on after it as if nothing was said. */
  waited?: boolean;
}

/** A research without a maximum of topics: it ends when its lead has no more. */
export const NO_MAXIMUM = 999;

export type PauseReason =
  | 'login' | 'limit' | 'human-check' | 'warning' | 'unknown' | 'timeout'
  | 'no-code' | 'blocked' | 'closed'
  /** Chrome closed before we knew which chat the message went to, if it went at all. */
  | 'unsure'
  /** The message is in the chat, and nothing answers it. */
  | 'no-answer'
  /** The site did not take the message, which is very long. */
  | 'too-long'
  /** Our own limit of messages in a day. */
  | 'day-limit'
  /** The lead of a research asks the user before it starts. */
  | 'questions'
  /** A research stopped for the user to read it. */
  | 'review';

export interface Step {
  /** Counts the messages of the room; it is part of the completion code. */
  turn: number;
  round: number;
  /** Which of the room's chats: the name of the chatbot, or `evaluator`. */
  chat: string;
  chatbot: ChatbotId;
  part?: ResearchPart;
  chatId: string | null;
  /** Its chatbot has not been given to it yet: others may be using it. */
  queued?: boolean;
  phase: 'planned' | 'sending' | 'sent' | 'answered';
  problem: PauseReason | null;
  /** The code was already asked for a second time. */
  codeAskedAgain: boolean;
  /** The message may be in the chat without an answer, because of a limit: ask for it. */
  unanswered?: boolean;
  /** When the usage limit that a second opinion met ends: it waits in the queue until then, or is left out, and its chatbot is not asked again before. */
  limitedUntil?: number;
  /** How many times its page was loaded again, because it showed nothing or stopped changing. */
  refreshed?: number;
  /** The chatbot refused, and the message went again to a new chat. */
  isSecondChat?: boolean;
  /** The user saw the answer without its code and chose to go on with it. */
  acceptAsIs: boolean;
  /** The user asked in the talk for so many topics, and the lead starts them. */
  goes?: number;
  /** How many times the message is in the chat. More than one is a mistake of ours. */
  copies: number;
  /** For an evaluator: who wrote answer A, answer B and so on. */
  authors: ChatbotId[] | null;
  /** The model and the mode that the site said it used. Null when it did not say, and missing in older rooms and where we can't read it. */
  mode?: string | null;
  sent: string;
  answer: string | null;
  code: CodeStatus | null;
  startedAt: string;
  endedAt: string | null;
}

export interface Notice {
  chatbot: ChatbotId;
  text: string;
  at: string;
}

export interface Room {
  version: 2;
  id: string;
  tool: ToolId;
  language: RoomLanguage;
  question: string;
  /** Written by a chatbot; without it the start of the question is the title. */
  title?: string | null;
  chatbots: ChatbotId[];
  evaluator: ChatbotId | null;
  /** `waiting`: its chatbots are busy with other rooms. */
  status: 'waiting' | 'running' | 'paused' | 'done' | 'stopped';
  pauseReason: PauseReason | null;
  /** When a room that waits for a usage limit tries again. */
  resumeAt?: number | null;
  /** Every pause so far, also those already solved. */
  pauses: PauseReason[];
  /** The page at each pause, with all its text masked, to find out later what happened. */
  shapes: string[];
  /** What the sites said when no answer came, in their words. It is how we learn their notices. */
  notices?: Notice[];
  limits: { rounds: number; minutes: number };
  /** Only in a research: the lead can ask first, it stops after each topic, and what the user said. */
  asksFirst?: boolean;
  stopsEach?: boolean;
  /** Gemini answers the brief with its Deep Research. */
  deep?: boolean;
  says?: Said[];
  /** What the user decided about each second opinion: off in the whole research or in some topics, and since when its marks count. */
  guests?: Partial<Record<ChatbotId, { isOff?: boolean; skips?: string[]; since?: string }>>;
  /** Topics that the lead proposed over the maximum and the user does not want, and after which message that was. */
  leftOut?: { id: string; turn: number }[];
  /** Said while it works: it goes to the lead at the end of the topic. */
  asks?: string;
  /** The highest number that a message had, also of those that were taken back. */
  lastTurn?: number;
  /** How long each part of a research took, without its pauses. */
  times?: Record<string, number[]>;
  /** Time already used before `runningSince`. */
  usedMs: number;
  runningSince: number | null;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
  /** Its messages are only in the storage; here it is just an entry in the list. */
  textAway: boolean;
  /** Where each chat is open now. */
  tabs: Record<string, number>;
  steps: Step[];
}

export interface RoomRequest {
  tool: ToolId;
  question: string;
  language: RoomLanguage;
  chatbots: ChatbotId[];
  evaluator: ChatbotId | null;
  rounds: number;
  asksFirst?: boolean;
  stopsEach?: boolean;
  deep?: boolean;
}

export function createRoom(request: RoomRequest): Room {
  const { rounds, ...rest } = request;
  const now = new Date().toISOString();
  return {
    version: 2, id: newRoomId(), ...rest,
    status: 'waiting', pauseReason: null, pauses: [], shapes: [],
    limits: { rounds, minutes: request.deep ? 120 : request.tool === 'research' ? 60 : 30 }, usedMs: 0, runningSince: null,
    createdAt: now, updatedAt: now, archived: false, textAway: false, tabs: {}, steps: [],
  };
}

export const isActive = (room: Room): boolean => room.status === 'running' || room.status === 'paused' || room.status === 'waiting';
export const isAnswered = (step: Step): boolean => step.phase === 'answered';

const MOST_NOTICES = 10;

/** The same words again are not another notice. */
export function addNotice(room: Room, chatbot: ChatbotId, text: string | undefined): Room {
  const before = room.notices ?? [];
  if (!text || before.some((item) => item.chatbot === chatbot && item.text === text)) return room;
  return { ...room, notices: [...before, { chatbot, text, at: new Date().toISOString() }].slice(-MOST_NOTICES) };
}

export function changeStep(room: Room, turn: number, change: Partial<Step>): Room {
  return { ...room, steps: room.steps.map((step) => (step.turn === turn ? { ...step, ...change } : step)) };
}
