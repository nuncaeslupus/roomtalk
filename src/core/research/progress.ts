/** Where a research is: its stages, what each chatbot does in them, how much is done and how long the rest takes. */
import type { ChatbotId } from '../../shared/chatbots.ts';
import { isActive, isAnswered, type ResearchPart, type Room, type Step } from '../room.ts';
import { usedMs } from '../stop.ts';
import { isOut, marksOf } from './guests.ts';
import { leadOf, readResearch, startedTopics, type Research, type Topic } from './research.ts';

export type State = 'done' | 'active' | 'held' | 'left';
/** The parts of a research that take their own time. In `together` the lead and the guests research at once. */
export type PhaseName = 'intake' | 'plan' | 'brief' | 'together' | 'review' | 'direct' | 'end';

export interface Task {
  chatbot: ChatbotId;
  step: Step | undefined;
  state: State;
  /** The user removed it from this topic. */
  isOut?: boolean;
  /** How good its answer was for the lead, from 1 to 5. */
  mark?: number;
}

export interface Phase {
  name: PhaseName;
  state: State;
  tasks: Task[];
}

export interface Stage {
  /** `plan`, the name of a topic, `direct-` and its message, or `end`. Conclusions with more work after them have the name of their chat, which starts with `end-`. */
  id: string;
  /** Its place among the topics, from 1. Zero for the start and the end. */
  number: number;
  topic: Topic | null;
  state: State;
  phases: Phase[];
}

export interface Progress {
  stages: Stage[];
  /** Topics that the lead would like to research, over the most that the user allowed. */
  extra: Topic[];
  current: Stage | undefined;
  done: number;
  total: number;
  percent: number;
  /** Null until each part was measured once. */
  minutesLeft: number | null;
}

const PHASE_OF: Partial<Record<ResearchPart, PhaseName>> = {
  intake: 'intake', plan: 'plan', brief: 'brief', study: 'together', opinion: 'together', review: 'review', fix: 'review', direct: 'direct', synthesis: 'end',
};
export const phaseOf = (step: Step): PhaseName | undefined => step.part && PHASE_OF[step.part];

/** Adds the time that a phase took, without its pauses, when it ends. */
export function withTime(room: Room, now: number): Room {
  const last = room.steps.findLast(isAnswered);
  const name = last && phaseOf(last);
  if (room.tool !== 'research' || !name || last !== room.steps.at(-1)) return room;
  const key = name === 'review' && last.part === 'fix' ? 'fix' : name;
  return { ...room, times: { ...room.times, [key]: [...(room.times?.[key] ?? []), usedMs(room, now)] } };
}

const stateOf = (states: State[]): State =>
  (['active', 'held'] as const).find((state) => states.includes(state)) ?? (states.every((state) => state === 'done') ? 'done' : 'left');

export function progressOf(room: Room, known: Research = readResearch(room), now = Date.now()): Progress {
  const lead = leadOf(room);
  const isMoving = room.status === 'running' || room.status === 'waiting';
  const taskOf = (steps: Step[], part: ResearchPart, chatbot = lead): Task => {
    let step = steps.findLast((item) => item.part === part && item.chatbot === chatbot);
    const next = step && steps.slice(steps.indexOf(step) + 1).find((item) => item.chat === step!.chat && item.part !== 'chat');
    // The last correction is what the lead does now.
    if (next?.part === 'fix') step = steps.findLast((item) => item.part === 'fix');
    const state = !step ? 'left' : isAnswered(step) ? 'done' : !isMoving || step.problem ? 'held' : step.queued ? 'left' : 'active';
    return { chatbot, step, state };
  };
  const phase = (name: PhaseName, tasks: Task[]): Phase => ({ name, tasks, state: stateOf(tasks.filter((task) => !task.isOut).map(({ state }) => state)) });

  const planSteps = room.steps.filter((step) => step.chat === 'plan');
  const planPhases = [...(room.asksFirst ? [phase('intake', [taskOf(planSteps, 'intake')])] : []), phase('plan', [taskOf(planSteps, 'plan')])];
  const stages: Stage[] = [{ id: 'plan', number: 0, topic: null, phases: planPhases, state: 'left' }];

  const started = startedTopics(room);
  const waiting = known.queue.filter(({ id }) => !started.some((item) => item.id === id));
  const syntheses = room.steps.filter((step) => step.part === 'synthesis');
  const work = room.steps.findLast((step) => step.part !== 'chat');
  // More work after the conclusions needs new ones.
  const old = syntheses.filter((step) => step !== work);
  const endStage = (id: string, steps: Step[]): Stage => ({ id, number: 0, topic: null, state: 'left', phases: [phase('end', [taskOf(steps, 'synthesis')])] });
  const places = Math.max(0, room.limits.rounds - started.length);
  const topics: Topic[] = [
    ...started.map(({ id }) => [...known.findings, ...known.queue].find((item) => item.id === id) ?? { id, topic: id, question: '' }),
    ...waiting.slice(0, places),
  ];
  topics.forEach((topic, index) => {
    const steps = started.find(({ id }) => id === topic.id)?.steps ?? [];
    while (old.length && (!steps.length || old[0]!.turn < steps[0]!.turn)) {
      const step = old.shift()!;
      stages.push(endStage(step.chat, [step]));
    }
    const others = room.chatbots.slice(1);
    const finding = known.findings.find(({ id }) => id === topic.id);
    const marks = finding ? marksOf(finding.opinions, others) : {};
    const isClosed = steps.some((step) => step.part === 'review');
    const guests = others.map((chatbot): Task => {
      const task = taskOf(steps, 'opinion', chatbot);
      return { ...task, ...(marks[chatbot] !== undefined && { mark: marks[chatbot] }), ...(!task.step && (isClosed || isOut(room, topic.id, chatbot)) && { isOut: true }) };
    });
    // Until 2026-12-31 the lead did its research with the brief.
    const isOld = guests.some(({ step }) => step) && !steps.some((step) => step.part === 'study');
    stages.push({
      id: topic.id, number: index + 1, topic, state: 'left',
      phases: [phase('brief', [taskOf(steps, 'brief')]), phase('together', [...(isOld ? [] : [taskOf(steps, 'study')]), ...guests]), phase('review', [taskOf(steps, 'review')])],
    });
  });
  for (const step of old) stages.push(endStage(step.chat, [step]));
  stages.push(endStage('end', syntheses.filter((step) => step === work)));
  for (const stage of stages) stage.state = stateOf(stage.phases.map(({ state }) => state));
  // The lead writes down what the user said before it goes on, and that is not a part of the way.
  const phases = stages.flatMap((stage) => stage.phases);
  if (work?.part === 'direct' && !isAnswered(work)) {
    const direct = phase('direct', [taskOf([work], 'direct')]);
    const at = stages.findIndex(({ state }) => state !== 'done');
    stages.splice(at, 0, { id: `direct-${work.turn}`, number: 0, topic: null, state: direct.state, phases: [direct] });
  }

  // Between two messages nobody is at it, and the stage still goes on.
  const current = stages.find(({ state }) => state === 'active' || state === 'held') ?? (isActive(room) ? stages.find(({ state }) => state !== 'done') : undefined);
  const isDone = phases.filter(({ state }) => state === 'done').length;
  return {
    stages, current,
    extra: waiting.slice(places),
    done: stages.filter(({ number, state }) => number && state === 'done').length,
    total: topics.length,
    percent: phases.length ? Math.floor((isDone / phases.length) * 100) : 0,
    minutesLeft: isActive(room) ? minutesOf(room, phases, now) : null,
  };
}

const middle = (times: number[] | undefined): number | null => (times?.length ? times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)]! : null);

function minutesOf(room: Room, phases: Phase[], now: number): number | null {
  const { times } = room;
  let left = 0;
  for (const { name, state } of phases) {
    if (state === 'done') continue;
    const usual = middle(times?.[name]) ?? (name === 'end' ? middle(times?.review) : null);
    // The questions wait for the user, and nobody knows how long the plan will be.
    if (usual === null) return null;
    left += state === 'left' ? usual : Math.max(60_000, usual - usedMs(room, now));
  }
  return Math.ceil(left / 60_000);
}
