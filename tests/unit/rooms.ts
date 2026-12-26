import type { CodeStatus } from '../../src/core/code.ts';
import { createRoom, type Room, type RoomRequest, type Step } from '../../src/core/room.ts';
import { TOOLS } from '../../src/core/tools/index.ts';

export const AREA = { left: 0, top: 0, width: 1, height: 1 };

export const roomOf = (request: Partial<RoomRequest> = {}): Room =>
  createRoom({ tool: 'conversation', question: 'Secret question', language: 'en', chatbots: ['chatgpt', 'gemini'], evaluator: null, rounds: 2, ...request }, AREA);

/** Plays a room without any browser until its tool ends it, or after `most` answers. */
export function play(room: Room, answerOf: (turn: number) => string, codeOf: (turn: number) => CodeStatus = () => 'done', most = 100): Room {
  let current = room;
  for (;;) {
    const next = current.steps.length < most ? TOOLS[current.tool].next(current) : [];
    if (next.length === 0) return current.steps.length < most ? { ...current, status: 'done' } : current;
    const steps = next.map((message, index): Step => {
      const turn = current.steps.length + 1 + index;
      return {
        turn, round: message.round, chat: message.chat, chatbot: message.chatbot, chatId: null, phase: 'answered', problem: null,
        codeAskedAgain: false, acceptAsIs: false, copies: 1, authors: message.authors ?? null, sent: message.text,
        answer: answerOf(turn), code: codeOf(turn), startedAt: '2026-01-01T00:00:00Z', endedAt: '2026-01-01T00:00:09Z',
      };
    });
    current = { ...current, steps: [...current.steps, ...steps] };
  }
}
