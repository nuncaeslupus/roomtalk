// Rooms with sample texts, for the pictures of the README and the video: nothing in them is a real conversation.
import { existsSync, readFileSync } from 'node:fs';
import type { RoomLanguage } from '../src/core/languages/index.ts';
import type { ResearchPart, Room } from '../src/core/room.ts';
import type { ChatbotId } from '../src/shared/chatbots.ts';
import { BRIEF, PLAN, playResearch, researchRoom, STUDY } from '../tests/unit/research-room.ts';
import { play, roomOf } from '../tests/unit/rooms.ts';

let language: RoomLanguage = 'en';
let texts: [english: string, text: string][] = [];
/** From here on, the rooms are in this language, with its file of `sample-texts/`. */
export function speak(chosen: RoomLanguage): void {
  language = chosen;
  const file = new URL(`sample-texts/${chosen}.json`, import.meta.url);
  if (chosen !== 'en' && !existsSync(file)) throw new Error(`There is no scripts/sample-texts/${chosen}.json`);
  texts = chosen === 'en' ? [] : Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>).sort(([a], [b]) => b.length - a.length);
}
/** The text with every part that has a translation translated: a whole answer, or lines inside one. */
export const say = (english: string): string => texts.reduce((text, [from, to]) => text.replaceAll(from, () => to), english);

export const QUESTION = 'What is the best way to learn Italian in three months?';
const ANSWERS: Partial<Record<ChatbotId, string>> = {
  chatgpt: 'Study **every day for 45 minutes**, not once a week for hours.\n\n1. Weeks 1–4: the 1,000 most common words, with spaced repetition.\n2. Weeks 5–8: two lessons a week with a tutor.\n3. Weeks 9–12: only Italian for films, news and notes.\n\nMeasure it with a short recording each Sunday.',
  gemini: 'Speaking early matters most. Book a **conversation partner from the first week**, even if you only know greetings.\n\n- Learn whole phrases, not single words.\n- Repeat aloud after a podcast for ten minutes a day.\n- Leave grammar for the doubts that come up.',
  claude: 'It depends on what you want to do with it. For a trip, **aim for level A2** and practise real situations: ordering, asking the way, small talk.\n\nThree months at an hour a day is about 90 hours, which is enough for that, but not for working in Italian.',
};
const JUDGE = '**Answer {chatgpt} is the best** because it is the only one with a plan for each week and a way to measure progress.\n\nAnswer {gemini} is right to start speaking in the first week, which {chatgpt} leaves for the second month. Answer {claude} sets the most realistic goal. The best plan joins the three.';

export function compared(): Room {
  let room = play(roomOf({ tool: 'compare', question: say(QUESTION), language, chatbots: ['chatgpt', 'gemini', 'claude'], evaluator: 'gemini', rounds: 1 }), () => 'An answer.');
  const authors = room.steps.at(-1)!.authors!;
  room = { ...room, steps: room.steps.map((step) => ({ ...step, answer: step.chat === 'evaluator' ? say(JUDGE).replace(/\{(\w+)\}/g, (_, id: ChatbotId) => 'ABC'[authors.indexOf(id)]!) : say(ANSWERS[step.chatbot]!) })) };
  return room;
}

const REVIEW = `## RT-FINDING
A first level of Italian takes 180 to 200 hours. VALIDATED.
## RT-HYPOTHESES
| Hypothesis | Pre-registered metric | Outcome | Evidence |
|---|---|---|---|
| Three months are enough for level A2 | 2 sources | VALIDATED | Two hours a day |
## RT-SOURCES
| Source | Tier | Verification | Disposition |
|---|---|---|---|
| Foreign Language Training | 1 | opened | used |
## RT-NOTES
Both sources count hours with a teacher.
## RT-OPINIONS
Gemini-1: quality 4. ChatGPT-1: quality 5.
## RT-IMPACT
No contradiction.
## RT-RULES
- **VALIDATED SHOULD** Plan two hours a day to reach level A2 in three months.
  Tags: hours, plan
  Tier 1: Foreign Language Training, US Department of State, 2024, state.gov, https://www.state.gov/foreign-language-training/ ; Guided learning hours, Cambridge English, 2024, cambridgeenglish.org, https://support.cambridgeenglish.org/
- **PROPOSED MAY** Start speaking in the first week, with whole phrases.
  Tags: speaking, plan
  Tier 1: Guided learning hours, Cambridge English, 2024, cambridgeenglish.org, https://support.cambridgeenglish.org/
## RT-DISCARDED
- **Only an app, with no speaking.** Rationale: no source found measures it.
- **Fluent in three months.** Rationale: diplomats need 24 weeks or more, full time.
## RT-SECTIONS
#### How long it takes
Level A2, enough for a trip, takes **180 to 200 hours**: about two hours a day for three months. To work in Italian, diplomats study full time for **24 to 30 weeks**.
## RT-REFERENCES
- Foreign Language Training, US Department of State, 2024, state.gov, https://www.state.gov/foreign-language-training/
- Guided learning hours, Cambridge English, 2024, cambridgeenglish.org, https://support.cambridgeenglish.org/
## RT-QUEUE
| ID | Topic | Objective / Key Question |
|---|---|---|
| new | Learning with songs | Do they help? |
## RT-JOURNEY
The hours set the plan.
## RT-SUMMARY
Plan the hours first.`;

/** In the second topic, where `finished` of the three chatbots have answered. After them, the lead compares. */
export function researched(finished = 1): Room {
  const plan = PLAN.replace('know which fruit to buy', 'know how long it takes and what to do each day').replace('- Theory: how fruit works\n- **Buying guide**: what to buy', '- How long it takes: from a first trip to a job\n- What to do each day: the plan').replace('The best fruit', 'Learning a language as an adult').replace('Apples | Are apples good?', 'How many hours it takes | How long until A2?')
    .replace('Pears | Are pears \\| quinces good?', 'Speaking from the first day | Does it help?');
  const { room } = playResearch(
    researchRoom({ question: say('How do adults learn a language fastest?'), language, chatbots: ['claude', 'chatgpt', 'gemini'] }), [],
    (_, part) => (part === 'plan' ? say(plan) : part === 'review' ? say(REVIEW) : GOOD[part as ResearchPart] ?? 'Done.'),
  );
  const second = room.steps.findIndex((step, at) => step.part === 'study' && room.steps.slice(0, at).some((before) => before.part === 'review'));
  const now = Date.now();
  const steps = room.steps.slice(0, second + Math.max(3, finished + 1)).map((step, at) => {
    const isWorking = at >= second + finished;
    const from = now - (isWorking ? 4 : 40 - at * 3) * 60_000;
    return { ...step, startedAt: new Date(from).toISOString(), endedAt: isWorking ? null : new Date(from + 150_000).toISOString(), ...(isWorking ? { phase: 'sent' as const, answer: null, code: null } : {}) };
  });
  return { ...room, title: say('Learning a language as an adult'), status: 'running', runningSince: now - 40 * 60_000, steps };
}
const GOOD: Partial<Record<ResearchPart, string>> = { brief: BRIEF, study: STUDY };

/** The room when it had only `answers` answers. */
export function comparing(room: Room, answers: number): Room {
  const now = Date.now();
  const steps = room.steps.filter((step) => step.chat !== 'evaluator' || answers >= 3).map((step, at) =>
    at < answers ? step : { ...step, startedAt: new Date(now - 40_000).toISOString(), endedAt: null, phase: 'sent' as const, answer: null, code: null });
  return { ...room, status: 'running', runningSince: now - 60_000, steps };
}

const TALK = [
  'Start with **the 1,000 most common words**. Without them, a conversation stops at hello. Speaking can wait until the second month.',
  'I would not wait. **Speak from the first week**, even with ten phrases: it shows you which words you really need.',
  'Fair point: speaking early chooses the words better than any list. Then **15 minutes of words and 15 of talking**, every day.',
  'Agreed. And one longer talk each week with a tutor, to correct mistakes before they become habits.',
  '**They agree on this plan:** every day, 15 minutes of words and 15 of talking, from the first week, plus one talk a week with a tutor.\n\nThey only differed on when to start speaking, and ChatGPT changed its mind.',
];
/** Two chatbots in turns; the last message is the conclusion. */
export const discussed = (): Room =>
  play(roomOf({ question: say(QUESTION), language, chatbots: ['chatgpt', 'claude'], evaluator: 'claude', rounds: 2 }), (turn) => say(TALK[turn - 1] ?? 'Done.'));

/** The discussion when it had only `messages` messages, with the next one on its way. */
export function discussing(room: Room, messages: number): Room {
  const now = Date.now();
  const steps = room.steps.slice(0, messages + 1).map((step, at) =>
    at < messages ? step : { ...step, startedAt: new Date(now - 20_000).toISOString(), endedAt: null, phase: 'sent' as const, answer: null, code: null });
  return { ...room, status: 'running', runningSince: now - 90_000, steps };
}
