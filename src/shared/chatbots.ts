export type ChatbotId = 'chatgpt' | 'gemini';

export interface Chatbot {
  id: ChatbotId;
  /** Brand name: the same in every language. */
  name: string;
  newChatUrl: string;
}

export const CHATBOTS: readonly Chatbot[] = [
  { id: 'chatgpt', name: 'ChatGPT', newChatUrl: 'https://chatgpt.com/' },
  { id: 'gemini', name: 'Gemini', newChatUrl: 'https://gemini.google.com/app' },
];
