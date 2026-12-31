import type { ChatbotId } from '../../shared/chatbots.ts';
import type { Room } from '../room.ts';

export interface NextMessage {
  chat: string;
  chatbot: ChatbotId;
  text: string;
  round: number;
  authors?: ChatbotId[];
}

/** A tool only decides what is said next. Sending, waiting, saving and recovering are not its job. */
export interface Tool {
  /** Called when every message so far has its answer. An empty list ends the room. */
  next(room: Room): NextMessage[];
  /** What to keep of a message once it is answered, when most of it is already in the room. */
  record?(sent: string): string;
  /** A better name for the room than the start of its question. */
  title?(room: Room): string | null;
}
