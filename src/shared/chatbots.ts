export type ChatbotId = 'chatgpt' | 'gemini';

export interface Chatbot {
  id: ChatbotId;
  /** Brand name: the same in every language. */
  name: string;
  newChatUrl: string;
  chatUrl(id: string): string;
}

export const CHATBOTS: readonly Chatbot[] = [
  { id: 'chatgpt', name: 'ChatGPT', newChatUrl: 'https://chatgpt.com/', chatUrl: (id) => `https://chatgpt.com/c/${id}` },
  { id: 'gemini', name: 'Gemini', newChatUrl: 'https://gemini.google.com/app', chatUrl: (id) => `https://gemini.google.com/app/${id}` },
];
