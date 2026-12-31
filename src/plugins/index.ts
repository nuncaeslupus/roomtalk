import { chatgpt } from './chatgpt/index.ts';
import { claude } from './claude/index.ts';
import { deepseek } from './deepseek/index.ts';
import { gemini } from './gemini/index.ts';
import { grok } from './grok/index.ts';
import { mistral } from './mistral/index.ts';
import type { ChatbotPlugin } from './types.ts';

export const PLUGINS: readonly ChatbotPlugin[] = [chatgpt, gemini, claude, deepseek, mistral, grok];
