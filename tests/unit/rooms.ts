import type { CodeStatus } from '../../src/core/code.ts';
import { createRoom, type Room, type RoomRequest, type Step } from '../../src/core/room.ts';
import type { NextMessage } from '../../src/core/tools/types.ts';
import { TOOLS } from '../../src/core/tools/index.ts';

export const roomOf = (request: Partial<RoomRequest> = {}): Room =>
  createRoom({ tool: 'conversation', question: 'Secret question', language: 'en', chatbots: ['chatgpt', 'gemini'], evaluator: null, rounds: 2, ...request });

/** The room with one more message and its answer. */
export function answered(room: Room, message: NextMessage, answer: string, code: CodeStatus = 'done'): Room {
  const step: Step = {
    turn: room.steps.length + 1, round: message.round, chat: message.chat, chatbot: message.chatbot, part: message.part, chatId: null, phase: 'answered', problem: null,
    codeAskedAgain: false, acceptAsIs: false, copies: 1, authors: message.authors ?? null, sent: message.text,
    answer, code, startedAt: '2026-01-01T00:00:00Z', endedAt: '2026-01-01T00:00:09Z',
  };
  return { ...room, steps: [...room.steps, step] };
}

/** Plays a room without any browser until its tool ends it, or after `most` answers. */
export function play(room: Room, answerOf: (turn: number) => string, codeOf: (turn: number) => CodeStatus = () => 'done', most = 100): Room {
  let current = room;
  for (;;) {
    const next = current.steps.length < most ? (TOOLS[current.tool].next(current) as NextMessage[]) : [];
    if (next.length === 0) return current.steps.length < most ? { ...current, status: 'done' } : current;
    for (const message of next) current = answered(current, message, answerOf(current.steps.length + 1), codeOf(current.steps.length + 1));
  }
}
