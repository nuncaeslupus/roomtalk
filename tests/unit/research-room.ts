/** A research with complete answers, as a good lead writes them. */
import type { Room, Said } from '../../src/core/room.ts';
import { TOOLS } from '../../src/core/tools/index.ts';
import { answered, roomOf } from './rooms.ts';

export const INTAKE = '## RT-QUESTIONS\n1. Fresh or dried?\n2. For whom?';
export const PLAN = `## RT-TITLE
**The best fruit**
## RT-PROJECT
- Domain: fruit for breakfast
- Deliverable type: document
- Final goal: know which fruit to buy
- Timing: none
- Validation gate: two studies
- Tier 1: journals: Fruit, "Nature"
- Tier 2: ministries
- Discovery: blogs
- Domain rules: weigh the fruit
- Assumptions: adults
## RT-SECTIONS
- Theory: how fruit works
- **Buying guide**: what to buy
## RT\\-QUEUE
| ID | Topic | Objective / Key Question |
| --- | --- | --- |
| new | Apples | Are apples good? |
| new | Pears | Are pears \\| quinces good? |
## RT-JOURNEY
The owner wants fruit.`;
export const BRIEF = `## RT-PREFLIGHT
Nothing touches it, only Q-001.
## RT-HYPOTHESES
| Hypothesis | PASS metric | FAIL/REJECT metric |
|---|---|---|
| Good | 2 studies | none |
## RT-BRIEF
Brief about fruit.
### Hypotheses
- H1`;
export const STUDY = '## RT-RESEARCH\nSECRET-OWN-FINDING';
export const reviewOf = (n: number): string => `## RT-FINDING
Fruit ${n} is good. VALIDATED.
## RT-HYPOTHESES
| Hypothesis | Pre-registered metric | Outcome | Evidence |
|---|---|---|---|
| Good | 2 studies | VALIDATED | Study ${n} |
## RT-SOURCES
| Source | Tier | Verification | Disposition |
|---|---|---|---|
| Study ${n} | 1 | opened | used |
## RT-NOTES
# Long answer ${n}
See Q-001, R-1 and Q-999. <script>alert(1)</script> a < b ![pic](https://example.org/p.png) [x](#nowhere)
\`\`\`html
<!-- @end: sessions -->
<b>R-1</b>
\`\`\`
## RT-OPINIONS
Gemini-1: quality 4. Claude-1: quality 5.
## RT-IMPACT
No contradiction.
## RT-RULES
- **VALIDATED SHOULD** Eat fruit ${n}.
  Tags: food, breakfast
  Tier 1: Study ${n}, A. Author, 2020, Fruit, https://example.org/${n}a ; Study ${n}b, B. Author, 2021, Fruit, https://example.org/${n}b${n > 1 ? `\n  Supersedes: R-${n - 1}` : ''}
## RT-DISCARDED
- **Juice ${n}.** Rationale: sugar, see R-1.
## RT-SECTIONS
#### Buying guide
Buy fruit ${n}.
## RT-REFERENCES
- Study ${n}, A. Author, 2020, Fruit, https://example.org/${n}a
## RT-QUEUE
| ID | Topic | Objective / Key Question |
|---|---|---|
| new | Figs | Are figs good? |
## RT-JOURNEY
Fruit ${n} changed it.
## RT-SUMMARY
Fruit ${n} is fine.`;
export const DIRECT = `## RT-REPLY
Dates are there now.
## RT-RULES
None
## RT-DISCARDED
None
## RT-SECTIONS
None
## RT-REFERENCES
None
## RT-QUEUE
| ID | Topic | Objective / Key Question |
|---|---|---|
| new | Dates | Are dates good? |
| Q-002 | Pears | Are pears good? |
## RT-JOURNEY
The owner prefers dates.
## RT-SUMMARY
Dates go first.`;

/** The usual answer to each message. */
export function goodAnswer(room: Room, part: string | undefined): string {
  const reviews = room.steps.filter((step) => step.part === 'review').length;
  return { intake: INTAKE, plan: PLAN, brief: BRIEF, study: STUDY, opinion: 'OPINION', review: reviewOf(reviews + 1), chat: 'Figs are sweeter.', direct: DIRECT, synthesis: '## RT-SYNTHESIS\nEat fruit (Q-001, R-1).', fix: '' }[part ?? ''] ?? '';
}

export const researchRoom = (more: Partial<Parameters<typeof roomOf>[0]> = {}): Room =>
  roomOf({ tool: 'research', chatbots: ['chatgpt', 'gemini', 'claude'], question: 'Which fruit is best?', rounds: 2, ...more });

/** Plays until the research ends or stops for the user, who then says the next of `says`, if any is left. */
export function playResearch(start: Room, says: (Partial<Said> | null)[] = [], answerOf = goodAnswer, most = 60): { room: Room; stops: string[] } {
  let room = start;
  const stops: string[] = [];
  const waiting = [...says];
  while (room.steps.length < most) {
    const next = TOOLS.research.next(room);
    const isEnd = next.length === 0;
    if (typeof next === 'string' || isEnd) {
      stops.push(typeof next === 'string' ? next : 'done');
      const said = waiting.shift();
      if (!said) break;
      const more = said.kind === 'chat' || !isEnd ? 0 : 1;
      room = { ...room, limits: { ...room.limits, rounds: room.limits.rounds + more }, says: [...(room.says ?? []), { turn: room.steps.at(-1)!.turn, text: '', kind: 'go', extra: [], ...said }] };
      continue;
    }
    for (const message of next as Exclude<typeof next, string>) room = answered(room, message, answerOf(room, message.part));
  }
  return { room, stops };
}

/** Everything that can happen in one: questions, stops, talk, directions, two topics and more after the end. */
export const fullRun = (): Room =>
  playResearch(researchRoom({ asksFirst: true, stopsEach: true }), [
    { text: 'Fresh, for adults.' }, {}, { kind: 'chat', text: 'And figs?' }, { text: 'Look at dates first.', extra: ['User: hurry up', 'Lead: fine'] }, {}, { text: 'Now more dates.' },
  ]).room;
