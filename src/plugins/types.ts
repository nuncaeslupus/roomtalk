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
  /** The site's own research mode. Without it, or when it can't be turned on, the message is an ordinary one. */
  deep?: {
    turnOn(doc: Document): Promise<void>;
    /** Called while we wait: accepts the plan and opens the report. `none`: the last answer is an ordinary one. */
    advance(doc: Document): 'none' | 'working' | 'report';
  };
  read(doc: Document): Message[];
  /** The model and the mode that the site says it uses now, in its own words. Null when the page does not say it. */
  mode?(doc: Document): string | null;
  /** In a tab that nobody sees its page can lose the connection and stay in the middle of an answer, while its chat goes on. */
  stalls?: boolean;
  /** What the site itself says that it is doing, such as how many pages it reads. */
  activity?(doc: Document): string | null;
  stop(doc: Document): void;
}
