/** The map of a research: every step from the question to the conclusions, with what each chatbot does now. */
import { answersDone, partsOf } from '../core/research/parts.ts';
import { progressOf, type Phase, type PhaseName, type Progress, type Stage, type State, type Task } from '../core/research/progress.ts';
import { isOut, type GuestChange } from '../core/research/guests.ts';
import { leadOf, type Research, type Topic } from '../core/research/research.ts';
import { isActive, type Room, type Step } from '../core/room.ts';
import { nameOf, type ChatbotId } from '../shared/chatbots.ts';
import { languageTag, t, type MessageKey } from '../shared/i18n.ts';
import type { ChatEvent, RoomOrder } from '../shared/messages.ts';
import { bubble, byId, element, redraw, typing } from './dom.ts';
import { isForUser, limitText } from './status.ts';
import { wire } from './wires.ts';

const DOES: Record<PhaseName, MessageKey> = { intake: 'doesIntake', plan: 'doesPlan', brief: 'doesBrief', together: 'doesTogether', review: 'doesReview', direct: 'doesDirect', end: 'doesEnd' };
const NOW: Record<PhaseName, MessageKey> = { intake: 'nowIntake', plan: 'nowPlan', brief: 'nowBrief', together: 'nowTogether', review: 'nowReview', direct: 'nowDirect', end: 'nowEnd' };
const THINKS: Record<PhaseName, MessageKey> = { intake: 'thinks', plan: 'thinks', brief: 'thinksBrief', together: 'thinksTogether', review: 'thinksReview', direct: 'thinks', end: 'thinks' };
export const STATE_TEXT: Record<State, MessageKey> = { done: 'researchStateDone', active: 'researchStateNow', held: 'researchStateHeld', left: 'researchStateLeft' };
/** A chatbot page tells that it is there every 20 seconds. */
const SILENT_MS = 90_000;
const LEAST_ZOOM = 0.3;
/** With more topics than these, those that are done and those to come share a box. */
const MOST_BOXES = 6;

export const listOf = (names: string[]): string => new Intl.ListFormat(languageTag()).format(names);

/** What the pages of the chatbots told since this page is open. */
const live = new Map<string, { at: number; says: string | null; text: string }>();
export function hearLive(event: ChatEvent): void {
  if (event.event !== 'alive' && event.event !== 'growing') return;
  const key = `${event.room}-${event.turn}`;
  const before = live.get(key);
  live.set(key, { at: Date.now(), says: event.event === 'alive' ? event.says ?? null : before?.says ?? null, text: event.event === 'growing' ? event.text : before?.text ?? '' });
}

export const minutesOf = (step: Step): string => {
  const minutes = Math.floor(((step.endedAt ? Date.parse(step.endedAt) : Date.now()) - Date.parse(step.startedAt)) / 60_000);
  return minutes < 1 ? t('researchJustNow') : t('researchMinutes', String(minutes));
};

export const spanText = (minutes: number): string => (minutes < 90 ? t('researchMinutes', String(minutes)) : t('researchHours', String(Math.round(minutes / 60))));

/** What a chatbot does at this moment, as far as its page shows it. */
export function activityOf(room: Room, step: Step, phase: PhaseName | undefined): string {
  const known = live.get(`${room.id}-${step.turn}`);
  const words = known?.text.split(/\s+/).filter(Boolean).length ?? 0;
  if (known && Date.now() - known.at > SILENT_MS) return t('liveSilent', spanText(Math.floor((Date.now() - known.at) / 60_000)));
  if (known?.says) return known.says;
  return words ? t('liveWrites', words.toLocaleString(languageTag())) : t(phase ? THINKS[phase] : 'thinks');
}

export const stageName = ({ id, number }: Stage): string => (id === 'plan' ? t('stagePlan') : id.startsWith('end') ? t('researchSynthesis') : id.startsWith('direct-') ? t('researchDirections') : t('stageTopic', String(number)));

/** What the user opened or closed, and how large the map is. */
const opened = new Map<string, boolean>();
let showsAll = false;
let zoom = 1;

type Box = { kind: 'stage'; stage: Stage; isOpen: boolean } | { kind: 'group'; key: string; stages: Stage[] };

/** Topics that are done, or still to come, share a box until the user opens it. */
function boxesOf({ stages, current }: Progress, room: string): Box[] {
  const boxes: Box[] = [];
  const isLong = stages.length > MOST_BOXES + 2;
  for (const stage of stages) {
    const isOpen = opened.get(`${room} ${stage.id}`) ?? (showsAll || stage === current);
    const last = boxes.at(-1);
    const key = `${room} ${stage.state}-${stage.number}`;
    if (isLong && !isOpen && stage.number && last?.kind === 'group' && last.stages[0]!.state === stage.state) last.stages.push(stage);
    else if (isLong && !isOpen && stage.number) boxes.push({ kind: 'group', key, stages: [stage] });
    else boxes.push({ kind: 'stage', stage, isOpen });
  }
  return boxes.flatMap((box): Box[] => (box.kind === 'group' && (box.stages.length < 2 || opened.has(box.key)) ? box.stages.map((stage) => ({ kind: 'stage', stage, isOpen: false })) : [box]));
}

/** A second opinion can be removed until its topic ends, and brought back while it can still answer. */
function guestButton(room: Room, stage: Stage, task: Task, isCurrent: boolean): HTMLElement | null {
  const { chatbot, state, isOut } = task;
  const isClosed = stage.phases.some(({ name, tasks }) => name === 'review' && tasks.some(({ step }) => step));
  if (room.archived || chatbot === leadOf(room) || (isOut ? isClosed : state === 'done' && !isCurrent)) return null;
  const isWhole = room.guests?.[chatbot]?.isOff === true;
  const label = isOut ? t(isWhole ? 'guestBringAll' : 'guestBring', nameOf(chatbot)) : t('guestRemove', nameOf(chatbot));
  const button = element('button', isOut ? 'link bring' : 'remove', ...(isOut ? [t('guestBack')] : []));
  button.title = label;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', () => {
    if (!isOut) return askRemove(room, stage, chatbot, isClosed || state === 'done');
    button.disabled = true;
    sendGuest(room, { chatbot, change: 'bring', topic: isWhole ? null : stage.id });
  });
  return button;
}

export const sendGuest = (room: Room, change: GuestChange): void => void chrome.runtime.sendMessage({ order: 'guest', id: room.id, ...change } satisfies RoomOrder);

/** Only this topic, or the whole research. An answer that is there already stays. */
function askRemove(room: Room, stage: Stage, chatbot: ChatbotId, isAnswered: boolean): void {
  const dialog = byId<HTMLDialogElement>('remove-dialog');
  const isLast = room.chatbots.slice(1).every((id) => id === chatbot || isOut(room, stage.id, id));
  byId('remove-title').textContent = t('removeTitle', nameOf(chatbot));
  byId('remove-text').textContent = [t(isAnswered ? 'removeAnswered' : 'removeText', nameOf(leadOf(room)), nameOf(chatbot)), ...(isLast ? [t('removeAlone', nameOf(leadOf(room)))] : [])].join(' ');
  byId('remove-topic').hidden = isAnswered;
  byId('remove-topic').textContent = t('removeTopic', String(stage.number));
  dialog.returnValue = '';
  dialog.onclose = () => {
    if (dialog.returnValue) sendGuest(room, { chatbot, change: 'drop', topic: dialog.returnValue === 'topic' ? stage.id : null });
  };
  dialog.showModal();
}

export const markText = (mark: number, lead: string): string => t('guestMark', mark.toLocaleString(languageTag()), lead);

function drawTask({ name }: Phase, { chatbot, step, state, isOut, mark }: Task, lead: string, pick: () => void, side: HTMLElement | null): HTMLElement {
  if (isOut) return element('div', 'task is-left is-out', element('span', 'who', element('i', 'mark'), bubble(chatbot), nameOf(chatbot)), element('small', '', t('guestOut')), ...(side ? [side] : []));
  const box = element('button', `task is-${state}`, element('span', 'who', element('i', 'mark'), bubble(chatbot), nameOf(chatbot)), element('small', '', t(DOES[name])));
  if (step && state !== 'left') {
    const about = element('small', 'live');
    about.dataset.turn = String(step.turn);
    about.dataset.phase = name;
    box.append(about);
  }
  if (mark !== undefined) box.append(element('small', mark <= 2 ? 'grade is-low' : 'grade', markText(mark, lead)));
  const parts = step && state !== 'left' ? partsOf(name) : [];
  if (parts.length) {
    const list = element('span', 'parts', ...parts.map(([, text]) => element('span', '', element('i', 'mark'), t(text))));
    list.dataset.turn = String(step!.turn);
    box.append(list);
  }
  box.addEventListener('click', pick);
  box.title = t('openAnswer');
  return side ? element('div', 'guest', box, side) : box;
}

/** Opens a stage among the answers, and in it what one chatbot did or will do. */
export type Pick = (id: string, task?: string) => void;
export const taskName = (phase: Phase, { chatbot }: Task): string => `${phase.name}-${chatbot}`;

function drawStage(room: Room, stage: Stage, isOpen: boolean, isCurrent: boolean, pick: Pick, fold: () => void): HTMLElement {
  const title = element('button', 'stage-title', element('span', 'who', element('i', 'mark'), element('strong', '', stageName(stage))), element('span', 'topic-name', stage.topic?.topic ?? ''), element('small', '', t(STATE_TEXT[stage.state])));
  title.title = [stage.topic?.topic, stage.topic?.question, t(STATE_TEXT[stage.state])].filter(Boolean).join('\n\n');
  title.addEventListener('click', fold);
  const box = element('li', `stage is-${stage.state}${isOpen ? ' open' : ''}${isCurrent ? ' current' : ''}`, element('div', 'stage-line', title));
  box.dataset.stage = stage.id;
  const detail = element('button', 'link', t('stageDetail'));
  detail.title = t('openAnswer');
  detail.addEventListener('click', () => pick(stage.id));
  const arrow = element('button', 'fold');
  for (const button of [title, arrow]) button.setAttribute('aria-expanded', String(isOpen));
  arrow.setAttribute('aria-label', arrow.title = t(isOpen ? 'stageFold' : 'stageUnfold'));
  arrow.addEventListener('click', fold);
  box.firstElementChild!.append(detail, arrow);
  if (isOpen) {
    box.append(element('div', 'branch', element('div', 'flow', ...stage.phases.map((phase) =>
      element('div', 'phase', ...phase.tasks.map((task) => drawTask(phase, task, nameOf(leadOf(room)), () => pick(stage.id, taskName(phase, task)), phase.name === 'together' ? guestButton(room, stage, task, isCurrent) : null)))))));
  }
  return box;
}

/** A topic that the lead proposed over the maximum: nobody decided yet to research it. */
function drawProposed({ id, topic, question }: Topic, pick: Pick): HTMLElement {
  const title = element('button', 'stage-title', element('span', 'who', element('i', 'mark'), element('strong', '', t('topicProposed'))), element('span', 'topic-name', topic), element('small', '', t('topicExtra')));
  title.title = [topic, question].join('\n\n');
  const detail = element('button', 'link', t('stageDetail'));
  for (const button of [title, detail]) button.addEventListener('click', () => pick(id));
  const box = element('li', 'stage is-left proposed', element('div', 'stage-line', title, detail));
  box.dataset.stage = id;
  return box;
}

/** What changes all the time: it is written in its place, so that nothing else moves. */
export function drawLive(room: Room): void {
  for (const place of document.querySelectorAll<HTMLElement>('#map .live')) {
    const step = room.steps.find(({ turn }) => String(turn) === place.dataset.turn);
    if (!step) continue;
    const isBusy = room.status === 'running' && step.answer === null && !step.problem;
    const again = step.refreshed && step.answer === null ? t('liveRefreshed', String(step.refreshed)) : '';
    const says = step.queued ? t('researchQueued') : isBusy ? `${activityOf(room, step, place.dataset.phase as PhaseName)} · ${minutesOf(step).replaceAll(' ', '\u00a0')}` : minutesOf(step);
    if (place.dataset.says === says) continue;
    place.dataset.says = says;
    place.replaceChildren(says, ...(isBusy ? [typing()] : []));
    place.parentElement!.title = [says, again].filter(Boolean).join('\n');
  }
  for (const list of document.querySelectorAll<HTMLElement>('#map .parts')) {
    const step = room.steps.find(({ turn }) => String(turn) === list.dataset.turn);
    const phase = list.parentElement!.querySelector<HTMLElement>('.live')!.dataset.phase as PhaseName;
    if (!step) continue;
    const done = step.answer === null ? answersDone(phase, live.get(`${room.id}-${step.turn}`)?.text ?? '') : partsOf(phase).length;
    [...list.children].forEach((item, index) => (item.className = index < done ? 'is-done' : index === done && step.answer === null && room.status === 'running' ? 'is-active' : 'is-left'));
  }
}

function sayNow(room: Room, { current, total }: Progress): Node[] {
  const phase = current?.phases.find(({ state }) => state === 'active' || state === 'held') ?? current?.phases.find(({ state }) => state !== 'done');
  const lead = nameOf(leadOf(room));
  const last = room.steps.at(-1);
  const isTalk = last?.answer === null && (last.part === 'chat' || last.part === 'direct');
  const title = !current ? '' : current.topic ? t('researchTopic', String(current.number), String(total), current.topic.topic) : stageName(current);
  const missing = phase?.name === 'together' && phase.tasks.some(({ state }) => state === 'done') ? phase.tasks.filter(({ state, isOut }) => state !== 'done' && !isOut).map(({ chatbot }) => nameOf(chatbot)) : [];
  const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
  const says = isTalk ? t(last.part === 'chat' ? 'nowTalks' : 'nowDirect', lead) : phase ? t(NOW[phase.name], lead) : '';
  const next = phase && current!.phases[current!.phases.indexOf(phase) + 1];
  // Over the tabs it says why a room is paused, and how it goes on.
  const isMoving = room.status === 'waiting' || room.status === 'running';
  const limited = isMoving ? room.steps.map(limitText).find((text) => text !== null) : null;
  const you = limited ?? (room.status === 'waiting' ? t('researchNobody') : room.status === 'running' ? t('youWait') : null);
  return [
    element('h2', '', isForUser(room) && room.pauseReason === 'review' ? t('nextUp', title) : title),
    element('p', '', upper(says), ...(missing.length ? [' ', element('strong', '', t('nowMissing', listOf(missing)))] : [])),
    ...(next && !isTalk ? [element('p', 'hint', t('nowNext', t(NOW[next.name], lead)))] : []),
    ...(you ? [element('p', 'you', you)] : []),
  ];
}

export function drawProgress(room: Room, known: Research, pick: Pick): Progress {
  const progress = progressOf(room, known);
  const { stages, extra, current, done, total, percent, minutesLeft } = progress;
  redraw(byId('now-text'), [room.id, room.status, room.pauseReason, current, total, room.steps.length], () => (isActive(room) ? sayNow(room, progress) : [element('h2', '', t(room.status === 'done' ? 'researchFinished' : 'roomStopped'))]));
  const shape = stages.map(({ id, topic, state, phases }) => [id, topic?.topic, state, phases.map((phase) => phase.tasks.map((task) => [task.state, task.step?.turn, task.isOut, task.mark]))]);
  const drawBoxes = (): void => redraw(byId('map'), [room.id, room.archived, room.guests, shape, extra, showsAll, [...opened], current?.id], () =>
    [...boxesOf(progress, room.id).map((box) => {
      if (box.kind === 'stage') {
        const key = `${room.id} ${box.stage.id}`;
        return drawStage(room, box.stage, box.isOpen, box.stage === current, pick, () => {
          opened.set(key, !box.isOpen);
          draw();
        });
      }
      const [first, last] = [box.stages[0]!, box.stages.at(-1)!];
      const button = element('button', 'stage-title', element('span', 'who', element('i', 'mark'), element('strong', '', t('stageTopics', String(first.number), String(last.number)))), element('span', 'topic-name', t('stageOpen')));
      button.title = box.stages.map((stage) => `${stage.number}. ${stage.topic!.topic}`).join('\n');
      button.addEventListener('click', () => {
        opened.set(box.key, true);
        draw();
      });
      return element('li', `stage group is-${first.state}`, element('div', 'stage-line', button));
    }), ...extra.map((topic) => drawProposed(topic, pick))]);
  const draw = (): void => {
    drawBoxes();
    drawLive(room);
    wire(byId('map'));
  };
  draw();
  byId('map-all').textContent = t(showsAll ? 'mapFold' : 'mapAll');
  redraw(byId('now-count'), [total, done, percent, minutesLeft, room.status], () => [
    Object.assign(element('progress'), { max: 100, value: percent }),
    element('p', 'count', [`${percent} %`, ...(total ? [t('researchDone', String(done), String(total))] : []), ...(isActive(room) ? [minutesLeft === null ? t('timeUnknown') : t(minutesLeft < 90 ? 'timeLeft' : 'timeLeftHours', spanText(minutesLeft))] : [])].join(' · ')),
  ]);
  return progress;
}

function setZoom(value: number): void {
  zoom = Math.min(1.5, Math.max(LEAST_ZOOM, value));
  byId('map').style.zoom = String(zoom);
}

/** Unfolds a stage before the map is drawn, and then brings it into view. */
export const unfoldStage = (room: string, id: string): void => void opened.set(`${room} ${id}`, true);
export const showStage = (id: string): void => byId('map').querySelector(`[data-stage="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' });

const centerMap = (): void => byId('map').querySelector('.current')?.scrollIntoView({ block: 'center' });

export function setUpMap(draw: () => Promise<unknown>, room: () => Room | null): void {
  byId('map-now').addEventListener('click', () => {
    showsAll = false;
    opened.clear();
    setZoom(1);
    void draw().then(centerMap);
  });
  byId('map-all').addEventListener('click', () => {
    showsAll = !showsAll;
    opened.clear();
    void draw();
  });
  byId('map-less').addEventListener('click', () => setZoom(zoom / 1.25));
  byId('map-more').addEventListener('click', () => setZoom(zoom * 1.25));
  setInterval(() => {
    const shown = room();
    if (shown && !byId('now').hidden) drawLive(shown);
  }, 5_000);
}
