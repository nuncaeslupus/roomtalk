import type { ChatbotId } from '../shared/chatbots.ts';

export type PageState = 'ready' | 'writing' | 'login' | 'limit' | 'human-check' | 'warning' | 'unknown';

export interface Message {
  role: 'user' | 'assistant';
  markdown: string;
}

/** Everything Roomtalk knows about one site. It runs inside that site's page. */
export interface ChatbotPlugin {
  id: ChatbotId;
  /** The only site that this plugin may touch. */
  origin: string;
  newChatUrl: string;
  chatIdFrom(url: string): string | null;
  /** Never guesses: `unknown` when the page does not look as expected. */
  state(doc: Document): PageState;
  /** Replaces what is in the box, then sends it. */
  send(doc: Document, text: string): Promise<void>;
  read(doc: Document): Message[];
  stop(doc: Document): void;
}
