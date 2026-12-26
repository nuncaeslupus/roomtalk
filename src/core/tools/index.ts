import type { ToolId } from '../room.ts';
import { compare } from './compare.ts';
import { conversation } from './conversation.ts';
import type { Tool } from './types.ts';

export const TOOLS: Record<ToolId, Tool> = { conversation, compare };
