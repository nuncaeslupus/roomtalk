import type { ScreenArea } from '../shared/messages.ts';
import type { Room, RoomRequest } from './room.ts';

/** What remains of a finished room for the test of many rooms. It never holds chat text. */
export interface RoomResult {
  status: Room['status'];
  answers: number;
  codes: (string | null)[];
  pauses: Room['pauses'];
  askedAgain: number;
  seconds: number;
}

export interface Batch {
  request: RoomRequest;
  area: ScreenArea;
  total: number;
  results: RoomResult[];
}

export function resultOf(room: Room): RoomResult {
  const answered = room.steps.filter((step) => step.phase === 'answered');
  const end = answered.at(-1)?.endedAt;
  return {
    status: room.status,
    answers: answered.length,
    codes: answered.map((step) => step.code),
    pauses: room.pauses,
    askedAgain: room.steps.filter((step) => step.codeAskedAgain).length,
    seconds: end ? Math.round((Date.parse(end) - Date.parse(room.steps[0]!.startedAt)) / 1000) : 0,
  };
}

export const isComplete = (result: RoomResult): boolean => result.status === 'done' && result.answers === 4 && !result.codes.includes(null);

export function summarize({ total, results, request }: Batch): object {
  return {
    version: 1,
    chatbots: request.chatbots,
    language: request.language,
    total,
    completed_rooms: results.filter(isComplete).length,
    rooms: results,
  };
}
