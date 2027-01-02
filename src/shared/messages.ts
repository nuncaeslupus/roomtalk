import type { CodeStatus } from '../core/code.ts';
import type { GuestChange } from '../core/research/guests.ts';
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
    /** The message was seen in the chat before. */
    wasSent?: boolean;
    /** Its page was loaded again. */
    wasStuck?: boolean;
    /** With the site's own research mode, if it has one that we know. */
    deep?: boolean;
    }
  /** Asks for what the user and the chatbot wrote there after the answer to this message. The reply is `ReadReply`. */
  | { chat: 'read'; room: string; turn: number }
  | { chat: 'stop' };

/** Null while the chat has not loaded. */
export type ReadReply = string[] | null;

export type Settled =
  | { outcome: 'answered'; code: CodeStatus | null; text: string; copies: number }
  | {
      outcome: Extract<PauseReason, 'login' | 'limit' | 'human-check' | 'warning' | 'unknown' | 'timeout' | 'no-code' | 'no-answer' | 'unsure' | 'too-long'>;
      /** For `limit`: when it ends, if the site says so. */
      ends?: number | null;
      /** For `no-code`: a line or two for a long message, as when a chatbot refuses. */
      isShort?: boolean;
      /** The page with its text masked. */
      shape?: string;
      /** What the page began to say after the message, when no answer came. */
      notice?: string;
    };

/** From a chat page to the background. `alive` also keeps the background from being shut down, and has what the site says about its work. */
export type ChatEvent = { room: string; turn: number } & (
  | { event: 'alive'; says?: string | null }
  /** What an answer says so far. Only the page of Roomtalk uses it, and nobody keeps it. */
  | { event: 'growing'; text: string }
  /** Asks for leave right before sending. Until then, everyone knows that nothing was sent. */
  | { event: 'sending' }
  /** With the model and the mode that the site shows, null when it shows none, and nothing where we don't know how to read it. `isNew`: the message was sent now, and not only found. */
  | { event: 'sent'; chatId: string | null; mode?: string | null; isNew?: boolean }
  | { event: 'settled'; chatId: string | null; result: Settled }
);

/** From the extension page to the background. */
export type RoomOrder =
  | { order: 'start'; request: RoomRequest }
  /** The user read the warning of a site and wants to use it again. */
  | { order: 'allow'; chatbot: ChatbotId }
  /** Without our own limits, which the user chose at their own risk. Those of the sites stay. */
  | { order: 'skip-limits'; on: boolean }
  /** The user talks with the lead of a research, or lets it go on, with `more` topics at most, or with these `topics` and none of the others that were proposed. */
  | { order: 'say'; id: string; text: string; kind: 'chat' }
  | { order: 'say'; id: string; text: string; kind: 'go'; more?: number; topics?: string[] }
  /** None of the topics that were proposed over the maximum. The research stays finished. */
  | { order: 'leave-topics'; id: string }
  /** Writes again, or takes back, what waits to be sent to the lead. */
  | { order: 'asks'; id: string; text: string }
  /** One more topic, over the maximum if needed. */
  | { order: 'topic'; id: string; text: string }
  | { order: 'most-topics'; id: string; most: number }
  /** Loads again the page of a message that is not answered, and looks at it from the start. */
  | { order: 'look'; id: string; turn: number }
  /** Removes a chatbot from a research, in one topic or in all, or brings it back. */
  | ({ order: 'guest'; id: string } & GuestChange)
  /** If a research stops after each topic. It can change at any time. */
  | { order: 'stops-each'; id: string; on: boolean }
  | { order: 'stop' | 'continue' | 'archive' | 'restore' | 'delete'; id: string };
