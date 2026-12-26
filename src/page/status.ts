import type { PauseReason, Room } from '../core/room.ts';
import { nameOf } from '../core/export.ts';
import { t, type MessageKey } from '../shared/i18n.ts';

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
};

export const STATUS_TEXT: Record<Room['status'], MessageKey> = {
  waiting: 'roomWaiting',
  running: 'roomRunning',
  paused: 'roomPaused',
  done: 'roomDone',
  stopped: 'roomStopped',
};

/** The whole explanation, for the room itself. The list shows only the short one. */
export function explain(room: Room): string {
  if (room.status !== 'paused' || !room.pauseReason) return t(STATUS_TEXT[room.status]);
  const step = room.steps.find((item) => item.problem !== null) ?? room.steps.at(-1);
  return t(PAUSE_TEXT[room.pauseReason], step ? nameOf(step.chatbot) : '');
}
