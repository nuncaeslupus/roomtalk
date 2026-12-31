import type { Room } from './room.ts';

/** What happened in every room, without a word of what was said in them. */
export function summarize(rooms: Room[]): object {
  const list = rooms.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));
  return {
    version: 2,
    completed_rooms: list.filter((room) => room.status === 'done').length,
    duplicate_messages: list.flatMap((room) => room.steps).filter((step) => step.copies > 1).length,
    rooms: list.map((room) => ({
      tool: room.tool,
      language: room.language,
      status: room.status,
      pauses: room.pauses,
      shapes: room.shapes,
      steps: room.steps.map((step) => ({
        chatbot: step.chatbot,
        round: step.round,
        part: step.part,
        problem: step.problem,
        refreshed: step.refreshed,
        phase: step.phase,
        code: step.code,
        askedAgain: step.codeAskedAgain,
        copies: step.copies,
        seconds: step.endedAt ? Math.round((Date.parse(step.endedAt) - Date.parse(step.startedAt)) / 1000) : null,
      })),
    })),
  };
}
