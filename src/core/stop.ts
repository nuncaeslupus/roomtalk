import { isAnswered, type Room } from './room.ts';

const lastRound = (room: Room): number => room.steps.at(-1)?.round ?? 0;

export function roundIsOver(room: Room): boolean {
  const steps = room.steps.filter((step) => step.round === lastRound(room));
  return steps.length === room.chatbots.length && steps.every(isAnswered);
}

/** Only for a finished round. The chatbots can end a room before its limit, and never extend it. */
export function shouldStop(room: Room): boolean {
  const round = lastRound(room);
  if (round >= room.limits.rounds) return true;
  // In the first round nobody has replied to a criticism yet, so "done" says little.
  if (round < 2) return false;
  return room.steps.filter((step) => step.round === round).every(({ code }) => code === 'done' || code === 'repeating');
}

export const usedMs = (room: Room, now: number): number => room.usedMs + (room.runningSince === null ? 0 : now - room.runningSince);

export const isOverTime = (room: Room, now: number): boolean => usedMs(room, now) >= room.limits.minutes * 60_000;
