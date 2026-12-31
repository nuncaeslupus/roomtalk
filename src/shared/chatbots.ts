export type ChatbotId = 'chatgpt' | 'gemini' | 'claude' | 'deepseek' | 'mistral' | 'grok';

export interface Chatbot {
  id: ChatbotId;
  /** Brand name: the same in every language. */
  name: string;
  /** Of its balloon. */
  color: string;
  /** Where the pictures of its answers are. The page of Roomtalk loads pictures from nowhere else. */
  pictureHosts: string[];
  newChatUrl: string;
  chatUrl(id: string): string;
  /** Closing a chat before its first answer is complete deletes it, so its message can go again. */
  forgetsUnanswered: boolean;
}

export const CHATBOTS: readonly Chatbot[] = [
  { id: 'chatgpt', name: 'ChatGPT', color: '#3fbf95', pictureHosts: ['images.openai.com'], newChatUrl: 'https://chatgpt.com/', chatUrl: (id) => `https://chatgpt.com/c/${id}`, forgetsUnanswered: false },
  { id: 'gemini', name: 'Gemini', color: '#7b93ff', pictureHosts: ['encrypted-tbn0.gstatic.com', 'encrypted-tbn1.gstatic.com', 'encrypted-tbn2.gstatic.com', 'encrypted-tbn3.gstatic.com'], newChatUrl: 'https://gemini.google.com/app', chatUrl: (id) => `https://gemini.google.com/app/${id}`, forgetsUnanswered: true },
  { id: 'claude', name: 'Claude', color: '#e8855c', pictureHosts: [], newChatUrl: 'https://claude.ai/new', chatUrl: (id) => `https://claude.ai/chat/${id}`, forgetsUnanswered: false },
  { id: 'deepseek', name: 'DeepSeek', color: '#45b4e6', pictureHosts: [], newChatUrl: 'https://chat.deepseek.com/', chatUrl: (id) => `https://chat.deepseek.com/a/chat/s/${id}`, forgetsUnanswered: false },
  { id: 'mistral', name: 'Mistral', color: '#eeb02e', pictureHosts: [], newChatUrl: 'https://chat.mistral.ai/work', chatUrl: (id) => `https://chat.mistral.ai/work/${id}`, forgetsUnanswered: false },
  { id: 'grok', name: 'Grok', color: '#8d929c', pictureHosts: [], newChatUrl: 'https://grok.com/', chatUrl: (id) => `https://grok.com/c/${id}`, forgetsUnanswered: false },
];

export const nameOf = (id: ChatbotId): string => CHATBOTS.find((item) => item.id === id)!.name;
