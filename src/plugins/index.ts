import { chatgpt } from './chatgpt/index.ts';
import { gemini } from './gemini/index.ts';
import type { ChatbotPlugin } from './types.ts';

export const PLUGINS: readonly ChatbotPlugin[] = [chatgpt, gemini];
