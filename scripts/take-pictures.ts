// Takes the pictures of the README from the real page, with sample texts: pnpm build && node scripts/take-pictures.ts
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import type { ResearchPart, Room } from '../src/core/room.ts';
import type { ChatbotId } from '../src/shared/chatbots.ts';
import { BRIEF, PLAN, playResearch, researchRoom, reviewOf, STUDY } from '../tests/unit/research-room.ts';
import { play, roomOf } from '../tests/unit/rooms.ts';

const QUESTION = 'What is the best way to learn Italian in three months?';
const ANSWERS: Partial<Record<ChatbotId, string>> = {
  chatgpt: 'Study **every day for 45 minutes**, not once a week for hours.\n\n1. Weeks 1–4: the 1,000 most common words, with spaced repetition.\n2. Weeks 5–8: two lessons a week with a tutor.\n3. Weeks 9–12: only Italian for films, news and notes.\n\nMeasure it with a short recording each Sunday.',
  gemini: 'Speaking early matters most. Book a **conversation partner from the first week**, even if you only know greetings.\n\n- Learn whole phrases, not single words.\n- Repeat aloud after a podcast for ten minutes a day.\n- Leave grammar for the doubts that come up.',
  claude: 'It depends on what you want to do with it. For a trip, **aim for level A2** and practise real situations: ordering, asking the way, small talk.\n\nThree months at an hour a day is about 90 hours, which is enough for that, but not for working in Italian.',
};
const JUDGE = (letterOf: (id: ChatbotId) => string): string => `**Answer ${letterOf('chatgpt')} is the best** because it is the only one with a plan for each week and a way to measure progress.\n\nAnswer ${letterOf('gemini')} is right to start speaking in the first week, which ${letterOf('chatgpt')} leaves for the second month. Answer ${letterOf('claude')} sets the most realistic goal. The best plan joins the three.`;

function compared(): Room {
  let room = play(roomOf({ tool: 'compare', question: QUESTION, chatbots: ['chatgpt', 'gemini', 'claude'], evaluator: 'gemini', rounds: 1 }), () => 'An answer.');
  const authors = room.steps.at(-1)!.authors!;
  room = { ...room, steps: room.steps.map((step) => ({ ...step, answer: step.chat === 'evaluator' ? JUDGE((id) => 'ABC'[authors.indexOf(id)]!) : ANSWERS[step.chatbot]! })) };
  return room;
}

/** In the second topic, with two chatbots still at work. */
function researched(): Room {
  const plan = PLAN.replace('The best fruit', 'Learning a language as an adult').replace('Apples | Are apples good?', 'How many hours it takes | How long until A2?')
    .replace('Pears | Are pears \\| quinces good?', 'Speaking from the first day | Does it help?');
  const { room } = playResearch(
    researchRoom({ question: 'How do adults learn a language fastest?', chatbots: ['claude', 'chatgpt', 'gemini'] }), [],
    (room, part) => (part === 'plan' ? plan : part === 'review' ? reviewOf(room.steps.filter((step) => step.part === 'review').length + 1).replace('Claude-1', 'ChatGPT-1').replace('Figs | Are figs good?', 'Learning with songs | Do they help?') : GOOD[part as ResearchPart] ?? 'Done.'),
  );
  const second = room.steps.findIndex((step, at) => step.part === 'study' && room.steps.slice(0, at).some((before) => before.part === 'review'));
  const now = Date.now();
  const steps = room.steps.slice(0, second + 3).map((step, at) => {
    const isWorking = at > second;
    const from = now - (isWorking ? 4 : 40 - at * 3) * 60_000;
    return { ...step, startedAt: new Date(from).toISOString(), endedAt: isWorking ? null : new Date(from + 150_000).toISOString(), ...(isWorking ? { phase: 'sent' as const, answer: null, code: null } : {}) };
  });
  return { ...room, title: 'Learning a language as an adult', status: 'running', runningSince: now - 40 * 60_000, steps };
}
const GOOD: Partial<Record<ResearchPart, string>> = { brief: BRIEF, study: STUDY };

const extension = resolve('dist');
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'roomtalk-')), {
  channel: 'chromium', locale: 'en-US', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2,
  args: ['--lang=en-US', '--proxy-server=http://127.0.0.1:9', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
const page = await context.newPage();
const home = `chrome-extension://${new URL(worker.url()).host}/page.html`;
for (const [name, room] of [['compare', compared()], ['research', researched()]] as const) {
  // Written once the page is open, so that Roomtalk does not go on with a room that is not real.
  await page.goto(home);
  await page.evaluate((one) => chrome.storage.local.set({ [`room:${one.id}`]: one }), room);
  await page.setViewportSize({ width: name === 'research' ? 1440 : 1280, height: name === 'research' ? 1120 : 800 });
  await page.goto(`${home}#room-${room.id}`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `docs/${name}.png` });
}
await context.close();
