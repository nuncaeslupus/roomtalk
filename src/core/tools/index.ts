import type { ToolId } from '../room.ts';
import { compare } from './compare.ts';
import { conversation } from './conversation.ts';
import { research } from './research.ts';
import type { Tool } from './types.ts';

export const TOOLS: Record<ToolId, Tool> = { conversation, compare, research };
