/** A pretend chat that answers every message of a research. */
import { BRIEF, DIRECT, INTAKE, PLAN, reviewOf, STUDY } from '../unit/research-room.ts';

/** A text inside the script of the page. */
export const asCode = (text: string): string => JSON.stringify(text).replaceAll('<', '\\u003c');

/** Every message of a research says what it is for. */
export const research = (before = ''): string => `${before}
  const text = question.includes('(This is the user') ? 'Figs are sweeter.'
    : question.includes('## RT-QUESTIONS') ? ${asCode(INTAKE)}
    : question.includes('## RT-PROJECT') ? ${asCode(PLAN)}
    : question.includes('## RT-PREFLIGHT') ? ${asCode(BRIEF)}
    : question.includes('## RT-RESEARCH') ? ${asCode(STUDY)}
    : question.includes('## RT-OPINIONS') ? ${asCode(reviewOf(1).replaceAll('Gemini-1', 'ChatGPT-1, Gemini-1'))}
    : question.includes('## RT-REPLY') ? ${asCode(DIRECT)}
    : question.includes('## RT-SYNTHESIS') ? '## RT-SYNTHESIS\\nEat fruit (Q-001).' : 'An opinion.';
  return text + '\\nRT-' + room + '-' + turn + '-done';`;
