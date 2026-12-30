export type ChatbotId = 'chatgpt' | 'gemini';

export interface Chatbot {
  id: ChatbotId;
  /** Brand name: the same in every language. */
  name: string;
  newChatUrl: string;
  chatUrl(id: string): string;
  /** Closing a chat before its first answer is complete deletes it, so its message can go again. */
  forgetsUnanswered: boolean;
}

export const CHATBOTS: readonly Chatbot[] = [
  { id: 'chatgpt', name: 'ChatGPT', newChatUrl: 'https://chatgpt.com/', chatUrl: (id) => `https://chatgpt.com/c/${id}`, forgetsUnanswered: false },
  { id: 'gemini', name: 'Gemini', newChatUrl: 'https://gemini.google.com/app', chatUrl: (id) => `https://gemini.google.com/app/${id}`, forgetsUnanswered: true },
];
