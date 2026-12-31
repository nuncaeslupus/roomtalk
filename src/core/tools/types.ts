import type { ChatbotId } from '../../shared/chatbots.ts';
import type { ResearchPart, Room } from '../room.ts';

export interface NextMessage {
  chat: string;
  chatbot: ChatbotId;
  text: string;
  round: number;
  authors?: ChatbotId[];
  part?: ResearchPart;
}

/** A tool only decides what is said next. Sending, waiting, saving and recovering are not its job. */
export interface Tool {
  /** Called when every message so far has its answer. An empty list ends the room, and a reason stops it for the user. */
  next(room: Room): NextMessage[] | 'questions' | 'review';
  /** What to keep of a message once it is answered, when most of it is already in the room. */
  record?(sent: string): string;
  /** A better name for the room than the start of its question. */
  title?(room: Room): string | null;
}
