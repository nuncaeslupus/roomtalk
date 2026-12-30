import { heldBy } from '../core/held.ts';
import type { PauseReason, Room } from '../core/room.ts';
import { nameOf } from '../core/export.ts';
import type { ChatbotId } from '../shared/chatbots.ts';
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
  'no-answer': 'pauseNoAnswer',
};

const STATUS_TEXT: Record<Room['status'], MessageKey> = {
  waiting: 'roomWaiting',
  running: 'roomRunning',
  paused: 'roomPaused',
  done: 'roomDone',
  stopped: 'roomStopped',
};

/** The short text of the list, which also says who keeps a room waiting. */
export function shortStatus(room: Room, held: Set<ChatbotId>): string {
  const chatbot = heldBy(room, held);
  return chatbot ? t('roomHeld', nameOf(chatbot)) : t(STATUS_TEXT[room.status]);
}

/** The whole explanation, for the room itself. The list shows only the short one. */
export function explain(room: Room, held: Set<ChatbotId>): string {
  if (room.status !== 'paused' || !room.pauseReason) return shortStatus(room, held);
  const step = room.steps.find((item) => item.problem !== null) ?? room.steps.at(-1);
  return t(PAUSE_TEXT[room.pauseReason], step ? nameOf(step.chatbot) : '');
}
