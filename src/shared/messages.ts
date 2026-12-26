import type { CodeStatus } from '../core/code.ts';
import type { PauseReason, RoomRequest } from '../core/room.ts';

/** From the background to a chat page. All of them can be repeated safely. */
export type ChatOrder =
  | { chat: 'deliver'; room: string; turn: number; text: string; hasHistory: boolean; askCode: string | null; acceptAsIs: boolean }
  | { chat: 'stop' };

export type Settled =
  | { outcome: 'answered'; code: CodeStatus | null; text: string }
  | { outcome: Extract<PauseReason, 'login' | 'limit' | 'human-check' | 'warning' | 'unknown' | 'timeout' | 'no-code'> };

/** From a chat page to the background. `alive` also keeps the background from being shut down. */
export type ChatEvent = { room: string; turn: number } & (
  | { event: 'alive' }
  | { event: 'sent'; chatId: string | null }
  | { event: 'settled'; chatId: string | null; result: Settled }
);

/** From the extension page to the background. */
export type RoomOrder =
  | { order: 'start'; request: RoomRequest; area: ScreenArea; rooms: number }
  | { order: 'stop' }
  /** Gives up this room and goes on with the next one of the test. */
  | { order: 'skip' }
  | { order: 'continue' };

export interface ScreenArea {
  left: number;
  top: number;
  width: number;
  height: number;
}
