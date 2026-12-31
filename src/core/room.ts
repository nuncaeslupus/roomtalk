import type { ChatbotId } from '../shared/chatbots.ts';
import { newRoomId, type CodeStatus, type RoomLanguage } from './code.ts';

export type ToolId = 'conversation' | 'compare' | 'research';

export type PauseReason =
  | 'login' | 'limit' | 'human-check' | 'warning' | 'unknown' | 'timeout'
  | 'no-code' | 'blocked' | 'closed'
  /** Chrome closed before we knew which chat the message went to, if it went at all. */
  | 'unsure'
  /** The message is in the chat, and nothing answers it. */
  | 'no-answer';

export interface Step {
  /** Counts the messages of the room; it is part of the completion code. */
  turn: number;
  round: number;
  /** Which of the room's chats: the name of the chatbot, or `evaluator`. */
  chat: string;
  chatbot: ChatbotId;
  chatId: string | null;
  phase: 'planned' | 'sending' | 'sent' | 'answered';
  problem: PauseReason | null;
  /** The code was already asked for a second time. */
  codeAskedAgain: boolean;
  /** The message may be in the chat without an answer, because of a limit: ask for it. */
  unanswered?: boolean;
  /** The user saw the answer without its code and chose to go on with it. */
  acceptAsIs: boolean;
  /** How many times the message is in the chat. More than one is a mistake of ours. */
  copies: number;
  /** For an evaluator: who wrote answer A, answer B and so on. */
  authors: ChatbotId[] | null;
  sent: string;
  answer: string | null;
  code: CodeStatus | null;
  startedAt: string;
  endedAt: string | null;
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
  /** `waiting`: its turn has not come, because one room sends at a time. */
  status: 'waiting' | 'running' | 'paused' | 'done' | 'stopped';
  pauseReason: PauseReason | null;
  /** When a room that waits for a usage limit tries again. */
  resumeAt?: number | null;
  /** Every pause so far, also those already solved. */
  pauses: PauseReason[];
  /** The page at each pause, with all its text masked, to find out later what happened. */
  shapes: string[];
  limits: { rounds: number; minutes: number };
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
}

export function createRoom(request: RoomRequest): Room {
  const { rounds, ...rest } = request;
  const now = new Date().toISOString();
  return {
    version: 2, id: newRoomId(), ...rest,
    status: 'waiting', pauseReason: null, pauses: [], shapes: [],
    limits: { rounds, minutes: request.tool === 'research' ? 60 : 30 }, usedMs: 0, runningSince: null,
    createdAt: now, updatedAt: now, archived: false, textAway: false, tabs: {}, steps: [],
  };
}

export const isActive = (room: Room): boolean => room.status === 'running' || room.status === 'paused' || room.status === 'waiting';
export const isAnswered = (step: Step): boolean => step.phase === 'answered';

export function changeStep(room: Room, turn: number, change: Partial<Step>): Room {
  return { ...room, steps: room.steps.map((step) => (step.turn === turn ? { ...step, ...change } : step)) };
}
