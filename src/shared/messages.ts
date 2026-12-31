import type { CodeStatus } from '../core/code.ts';
import type { PauseReason, RoomRequest } from '../core/room.ts';
import type { ChatbotId } from './chatbots.ts';

/** From the background to a chat page. All of them can be repeated safely. */
export type ChatOrder =
  | {
      chat: 'deliver';
      room: string;
      turn: number;
      text: string;
      /** The chat already has messages, so an empty one has not loaded yet. */
      hasHistory: boolean;
      /** The chat that this message is the first of. If the site lost that chat, the message goes again. */
      startedChat: string | null;
      askCode: string | null;
      /** What to say when the message is there and nothing answers it. Only after a usage limit. */
      askAnswer: string | null;
      /** How long an answer can take. */
      minutes: number;
      acceptAsIs: boolean;
    }
  | { chat: 'stop' };

export type Settled =
  | { outcome: 'answered'; code: CodeStatus | null; text: string; copies: number }
  | {
      outcome: Extract<PauseReason, 'login' | 'limit' | 'human-check' | 'warning' | 'unknown' | 'timeout' | 'no-code' | 'no-answer' | 'unsure'>;
      /** For `limit`: when it ends, if the site says so. */
      ends?: number | null;
      /** The page with its text masked. */
      shape?: string;
    };

/** From a chat page to the background. `alive` also keeps the background from being shut down. */
export type ChatEvent = { room: string; turn: number } & (
  | { event: 'alive' }
  /** What an answer says so far. Only the page of Roomtalk uses it, and nobody keeps it. */
  | { event: 'growing'; text: string }
  /** Asks for leave right before sending. Until then, everyone knows that nothing was sent. */
  | { event: 'sending' }
  | { event: 'sent'; chatId: string | null }
  | { event: 'settled'; chatId: string | null; result: Settled }
);

/** From the extension page to the background. */
export type RoomOrder =
  | { order: 'start'; request: RoomRequest }
  /** The user read the warning of a site and wants to use it again. */
  | { order: 'allow'; chatbot: ChatbotId }
  | { order: 'stop' | 'continue' | 'archive' | 'restore' | 'delete'; id: string };
