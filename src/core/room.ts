import type { ChatbotId } from '../shared/chatbots.ts';
import { newRoomId, withCodeRequest, type CodeStatus, type RoomLanguage } from './code.ts';
import { PROMPTS } from './prompts.ts';

export type PauseReason =
  | 'login' | 'limit' | 'human-check' | 'warning' | 'unknown' | 'timeout'
  | 'no-code' | 'blocked' | 'closed' | 'user';

export interface Step {
  turn: number;
  chatbot: ChatbotId;
  chatId: string | null;
  phase: 'planned' | 'sending' | 'sent' | 'answered';
  /** The code was already asked for a second time. */
  codeAskedAgain: boolean;
  /** The user saw the answer without its code and chose to go on with it. */
  acceptAsIs: boolean;
  sent: string;
  answer: string | null;
  code: CodeStatus | null;
  startedAt: string;
  endedAt: string | null;
}

export interface Room {
  version: 1;
  id: string;
  language: RoomLanguage;
  question: string;
  chatbots: ChatbotId[];
  status: 'running' | 'paused' | 'done' | 'stopped';
  pauseReason: PauseReason | null;
  /** Every pause so far, also those already solved. */
  pauses: PauseReason[];
  limits: { messages: number; minutes: number };
  /** Where each chat is open now. */
  tabs: Partial<Record<ChatbotId, number>>;
  steps: Step[];
}

export interface RoomRequest {
  question: string;
  language: RoomLanguage;
  chatbots: ChatbotId[];
}

export function createRoom({ question, language, chatbots }: RoomRequest): Room {
  return addStep({
    version: 1,
    id: newRoomId(),
    language,
    question,
    chatbots,
    status: 'running',
    pauseReason: null,
    pauses: [],
    limits: { messages: 4, minutes: 30 },
    tabs: {},
    steps: [],
  });
}

/** Plans the next message, or ends the room when it has sent all that it may. */
export function addStep(room: Room): Room {
  const turn = room.steps.length + 1;
  if (turn > room.limits.messages) return { ...room, status: 'done' };

  const chatbot = room.chatbots[(turn - 1) % room.chatbots.length]!;
  const before = room.steps.at(-1)?.answer ?? '';
  const prompts = PROMPTS[room.language];
  const text =
    turn === 1 ? room.question
    : turn <= room.chatbots.length ? prompts.first(room.question, before)
    : prompts.reply(before);
  const step: Step = {
    turn,
    chatbot,
    chatId: room.steps.findLast((item) => item.chatbot === chatbot)?.chatId ?? null,
    phase: 'planned',
    codeAskedAgain: false,
    acceptAsIs: false,
    sent: withCodeRequest(text, room.id, turn, room.language),
    answer: null,
    code: null,
    startedAt: new Date().toISOString(),
    endedAt: null,
  };
  return { ...room, steps: [...room.steps, step] };
}
