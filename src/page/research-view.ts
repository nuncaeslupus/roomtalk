/** A research in the page: its progress, the report so far, and the talk with the lead. */
import { knownOf } from '../core/research/checks.ts';
import { leadOf, startedTopics, textOf, sectionsOf, topicOfStep, type Research } from '../core/research/research.ts';
import { proposalOf, type GuestChange } from '../core/research/guests.ts';
import { progressOf, type Phase, type Progress, type Stage, type Task } from '../core/research/progress.ts';
import { reportParts, topicParts, type ReportPart } from '../core/research/report.ts';
import { sourceOf } from '../core/research/source.ts';
import { isActive, isAnswered, type ResearchPart, type Room, type Step } from '../core/room.ts';
import { allProblems, lastWork } from '../core/tools/research.ts';
import { CHATBOTS, nameOf } from '../shared/chatbots.ts';
import { languageTag, t, type MessageKey } from '../shared/i18n.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { awayIcon, bubble, byId, element, redraw } from './dom.ts';
import { makeFoldable, stateLine } from './fold.ts';
import { drawMarkdown, drawSafe } from './markdown.ts';
import { drawProgress, sendGuest, setUpMap, showStage, stageName, STATE_TEXT, taskName, unfoldStage } from './progress-view.ts';
import { isForUser } from './status.ts';
import { topicChoices } from './topic-count.ts';

const PART_TEXT: Record<ResearchPart, MessageKey> = {
  intake: 'researchQuestions', plan: 'researchPlan', brief: 'researchBrief', study: 'researchStudy', opinion: 'researchOpinion', review: 'researchReview',
  fix: 'researchCheck', chat: 'researchAnswerYou', direct: 'researchDirections', synthesis: 'researchSynthesis',
};
const USUAL_MORE = 3;

export const stepTitle = (step: Step): string => `${nameOf(step.chatbot)}${step.part ? ` · ${t(PART_TEXT[step.part])}` : ''}`;

/** They are shown topic by topic. */
const NOTES = 'Session Notes';

interface Made {
  key: string;
  known: Research;
  parts: ReportPart[];
}
let made: Made | null = null;

/** The document takes a moment to make, so it is made again only when an answer or the user changed it. */
function make(room: Room): Made {
  const key = JSON.stringify([room.id, room.says, room.leftOut, room.steps.map((step) => [step.turn, step.answer?.length])]);
  if (made?.key === key) return made;
  const known = knownOf(room);
  const source = sourceOf(known, room.language);
  made = { key, known, parts: known.version === '0' ? [] : reportParts(known, source, room.language).flatMap((part) => (part.name === NOTES && known.findings.length ? topicParts(part) : [part])) };
  return made;
}

type Tab = 'progress' | 'answers' | 'report';
/** What the user opened in each room: a tab, a stage of the progress, and a part of the report. */
const openTab = new Map<string, Tab>();
const openStage = new Map<string, string>();
const openPart = new Map<string, string>();
/** Rooms that were waiting for the user the last time they were drawn. */
const waited = new Set<string>();
/** Where the user opened or closed the talk with the lead. */
const openTalk = new Map<string, boolean>();

let redrawRoom: () => Promise<unknown> = () => Promise.resolve();

/** What each part of the report is, for somebody who opens it for the first time. */
const ABOUT: Record<string, MessageKey> = {
  'Current State': 'aboutState', 'Deliverable Synthesis': 'aboutSynthesis', 'Project Specification': 'aboutProject', 'Open Research Queue': 'aboutQueue', 'Research Tracker': 'aboutTracker',
  'Adopted Rules': 'aboutRules', 'Discarded Alternatives': 'aboutDiscarded', 'Session Notes': 'aboutNotes', 'Reasoning Journey': 'aboutJourney', References: 'aboutReferences', Changelog: 'aboutChanges',
};
const WORK = ['Adopted Rules', 'Discarded Alternatives', 'Reasoning Journey', 'References'];
const PROJECT = ['Project Specification', 'Open Research Queue', 'Research Tracker', 'Changelog'];

/** A line of the list at the side. */
function choice(isChosen: boolean, className: string, go: () => void, ...content: (Node | string)[]): HTMLElement {
  const button = element('button', className, ...content);
  if (isChosen) button.setAttribute('aria-current', 'true');
  button.addEventListener('click', go);
  return button;
}

/** With many lines, the one that is open can be far down in its list. A line already in sight, such as one just clicked, stays where it is. */
function showChosen(before: string | undefined): void {
  const list = byId('topics');
  const line = list.querySelector<HTMLElement>('[aria-current]');
  if (!line || line.textContent === before) return;
  const [box, place] = [list.getBoundingClientRect(), line.getBoundingClientRect()];
  if (place.bottom <= box.top || place.top >= box.bottom) list.scrollTop += place.top - box.top - 60;
}

function drawReport(room: Room, { known, parts, key }: Made): void {
  const part = parts.find(({ id }) => id === openPart.get(room.id)) ?? parts[0];
  byId('report-about').hidden = !part;
  if (!part) {
    byId('topics').hidden = true;
    return redraw(byId('steps'), [room.id, 'no report'], () => [element('p', 'hint', t('researchNoReport'))]);
  }
  const last = room.steps.findLast((step) => step.answer !== null && step.part !== 'chat' && step.part !== 'opinion' && step.part !== 'study' && step.part !== 'brief');
  const { number, day } = { number: known.findings.length, day: new Date(last?.endedAt ?? room.updatedAt) };
  const when = new Intl.DateTimeFormat(languageTag(), { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(day);
  const isFinal = room.status === 'done';
  redraw(byId('report-about'), [room.id, known.version, when, isFinal], () => [
    element('p', '', element('strong', '', t(isFinal ? 'reportFinalAbout' : number ? 'reportHas' : 'reportEmpty', String(number), String(number + Math.min(known.queue.length, Math.max(0, room.limits.rounds - number)))))),
    element('p', 'hint', t(isFinal ? 'reportWhenFinal' : 'reportWhen', when, known.version)),
  ]);
  const go = (id: string, place?: string): void => {
    openPart.set(room.id, id);
    void redrawRoom().then(() => (place ? document.getElementById(place) : byId('report-about'))?.scrollIntoView({ block: place ? 'start' : 'nearest' }));
  };
  const groups: [MessageKey, ReportPart[]][] = [
    ['reportKnown', parts.filter(({ name }) => !WORK.includes(name) && !PROJECT.includes(name) && name !== NOTES)],
    ['reportTopics', parts.filter(({ name }) => name === NOTES)],
    ['reportHow', parts.filter(({ name }) => WORK.includes(name))],
    ['reportProject', parts.filter(({ name }) => PROJECT.includes(name))],
  ];
  byId('topics').hidden = false;
  const before = byId('topics').querySelector('[aria-current]')?.textContent;
  redraw(byId('topics'), [room.id, 'report', part.id, parts.map(({ title }) => title)], () => groups.filter(([, items]) => items.length).flatMap(([name, items]) => [
    element('h3', '', t(name)), ...items.map((item, index) => choice(item === part, 'part', () => go(item.id), element('span', '', ...(item.name === NOTES && known.findings.length ? [`${index + 1}. `] : []), ...drawSafe(item.title).childNodes))),
  ]));
  showChosen(before);
  redraw(byId('steps'), [room.id, 'report', part.id, key], () => {
    const text = drawSafe(part.body);
    text.addEventListener('click', (event) => {
      const link = (event.target as HTMLElement).closest('a[href^="#"]');
      if (!link) return;
      // The address of this page says which room is open.
      event.preventDefault();
      const id = link.getAttribute('href')!.slice(1);
      const place = parts.find(({ body }) => body.includes(`id="${id}"`));
      if (place) go(place.id, id);
    });
    return [element('article', 'card report', element('h2', '', ...drawSafe(part.title).childNodes), ...(ABOUT[part.name] ? [element('p', 'hint', t(ABOUT[part.name]!))] : []), text)];
  });
}

interface Place {
  part: ResearchPart | undefined;
  draw: () => HTMLElement;
}

/** What a chatbot will do, in the place where its answer will be. */
function drawPending(place: string, phase: Phase, task: Task, part: ResearchPart): HTMLElement {
  const title = element('h2', '', bubble(task.chatbot), `${nameOf(task.chatbot)} · ${t(PART_TEXT[part])}`, stateLine('left', t(task.isOut ? 'guestOut' : 'notYet')));
  const card = element('article', 'card pending', title, element('p', 'hint', t(task.isOut ? 'guestOutAbout' : 'pendingAbout')));
  card.dataset.task = taskName(phase, task);
  makeFoldable(card, title, `${place} ${card.dataset.task}`, true);
  return card;
}

/** One below the other. Those who work at the same time leave from the one before and meet in the next. */
function drawTree(places: Place[]): HTMLElement[] {
  const drawn: HTMLElement[] = [];
  for (const { part, draw } of places) {
    if (part === 'study' || part === 'opinion') {
      if (drawn.at(-1)?.className !== 'fork') drawn.push(element('div', 'fork'));
      drawn.at(-1)!.append(element('div', 'limb', draw()));
    } else drawn.push(draw());
  }
  return drawn;
}

const partOf = (phase: Phase, task: Task, lead: string): ResearchPart =>
  phase.name === 'together' ? (task.chatbot === lead ? 'study' : 'opinion') : phase.name === 'end' ? 'synthesis' : phase.name;

function placesOf(room: Room, steps: Step[], stage: Stage | undefined, drawStep: (step: Step) => HTMLElement): Place[] {
  const places: Place[] = [];
  const tasks = (stage?.phases ?? []).flatMap((phase) => phase.tasks.map((task) => ({ phase, task })));
  for (const step of steps) {
    const said = (step.part === 'chat' || step.part === 'direct') && room.says?.findLast(({ turn }) => turn < step.turn)?.text;
    if (said) places.push({ part: undefined, draw: () => element('article', 'card', element('h2', '', t('researchYou')), drawMarkdown(said)) });
    const at = tasks.find(({ task }) => task.step === step);
    places.push({ part: step.part, draw: () => {
      const card = drawStep(step);
      if (at) card.dataset.task = taskName(at.phase, at.task);
      return card;
    } });
  }
  for (const { phase, task } of tasks) {
    if (task.step) continue;
    const part = partOf(phase, task, leadOf(room));
    places.push({ part, draw: () => drawPending(`${room.id} ${stage!.id}`, phase, task, part) });
  }
  return places;
}

function drawAnswers(room: Room, known: Research, { stages, extra, current }: Progress, drawStep: (step: Step) => HTMLElement): void {
  const wanted = openStage.get(room.id);
  const usual = current?.id ?? (room.status === 'done' ? 'end' : 'plan');
  const chosen = wanted && [...stages, ...extra].some(({ id }) => id === wanted) ? wanted : usual;
  const stage = stages.find(({ id }) => id === chosen);
  byId('topics').hidden = false;
  const before = byId('topics').querySelector('[aria-current]')?.textContent;
  const topics = [...stages.map((item) => ({ id: item.id, name: item.topic?.topic ?? stageName(item), number: item.number, state: item.state })), ...extra.map(({ id, topic }) => ({ id, name: topic, number: 0, state: 'extra' as const }))];
  redraw(byId('topics'), [room.id, chosen, topics], () => topics.flatMap(({ id, name, number, state }) => {
    const line = choice(id === chosen, `is-${state === 'extra' ? 'left' : state}`, () => goToAnswer(room.id, id), element('i', 'mark'), element('span', '', number ? `${number}. ${name}` : name), element('small', '', t(state === 'extra' ? 'topicExtra' : STATE_TEXT[state])));
    line.title = name;
    if (id !== chosen) return [line];
    const back = element('button', 'link', t('seeProgress'));
    back.addEventListener('click', () => goToProgress(room.id, id));
    return [line, back];
  }));
  showChosen(before);

  const { rounds } = room.limits;
  redraw(byId('topics-why'), [room.id, rounds], () => [new Text(t('topicsWhy', nameOf(leadOf(room))))]);
  const started = startedTopics(room).length;
  redraw(byId('most-topics'), [room.id, rounds, started], () => topicChoices(rounds, Math.max(1, started)));

  const steps = room.steps.filter((step) => (chosen === 'plan' ? step.chat === 'plan' : chosen === 'end' ? step.chat.startsWith('end-') && !stages.some(({ id }) => id === step.chat) : chosen.startsWith('end-') ? step.chat === chosen : chosen.startsWith('direct-') ? chosen === `direct-${step.turn}` : topicOfStep(step) === chosen));
  const waits = chosen === usual ? room.asks : '';
  redraw(byId('steps'), [room.id, chosen, room.status, known.version, waits, stage?.state, steps.map((step) => [step.turn, step.answer, step.chatId, step.problem, step.queued, step.mode]), room.guests], () => {
    const finding = known.findings.find((item) => item.id === chosen);
    const topic = finding ?? known.queue.find((item) => item.id === chosen);
    return [
      ...(chosen === 'plan' ? [element('article', 'card', element('h2', '', t('yourQuestion')), drawMarkdown(room.question))] : []),
      ...(topic ? [element('article', 'card', element('h2', '', topic.topic), drawMarkdown(finding ? `${topic.question}\n\n**${finding.finding}**\n\n${known.changes.find(({ version }) => version === finding.version)?.summary ?? ''}` : topic.question))] : []),
      ...(steps.length || (stage && stage.id === current?.id) ? [] : [element('p', 'hint', stage ? t(chosen === 'end' ? 'endPending' : 'researchPending') : t('topicExtraAbout', nameOf(leadOf(room))))]),
      ...drawTree(placesOf(room, steps, stage, drawStep)),
      ...(waits ? [element('article', 'card pending', element('h2', '', t('researchYou'), element('span', 'hint', t('waitsShort'))), drawMarkdown(waits))] : []),
      ...(finding ? [element('p', 'topic-end', element('span', 'is-done', element('i', 'mark'), t('topicEnd', String(stage!.number))))] : []),
    ];
  });
}

/** The way back: where a stage is in the map. */
function goToProgress(room: string, id: string): void {
  unfoldStage(room, id);
  openTab.set(room, 'progress');
  void redrawRoom().then(() => showStage(id));
}

/** Opens a stage in its tab, at what a chatbot did or will do there. */
function goToAnswer(room: string, id: string, task?: string): void {
  openStage.set(room, id);
  openTab.set(room, 'answers');
  void redrawRoom().then(() => {
    const place = task ? document.querySelector<HTMLElement>(`#steps [data-task="${CSS.escape(task)}"]`) : null;
    if (place?.matches('.folded')) place.querySelector<HTMLElement>('.fold')!.click();
    if (place) place.scrollIntoView({ block: 'start' });
    else if (byId('contents').getBoundingClientRect().top < 0) byId('contents').scrollIntoView({ block: 'start' });
  });
}

/** When the lead gets what the user says while it works. */
function whenHeard(room: Room): string {
  const lead = nameOf(leadOf(room));
  if (isForUser(room) || !isActive(room)) return t('waitsGo', lead);
  if (room.steps.at(-1)?.part === 'chat') return t('waitsAnswer', lead);
  const { current } = progressOf(room, make(room).known);
  return current?.number ? t('waitsTopic', lead, String(current.number)) : t(current?.id === 'end' ? 'waitsEnd' : current?.id.startsWith('direct-') ? 'waitsAnswer' : 'waitsPlan', lead);
}

/** The lead thinks that a chatbot does not help. The research goes on meanwhile, and the user decides. */
function drawProposal(room: Room, known: Research): void {
  const isLeft = room.status !== 'done' && !room.archived && progressOf(room, known).stages.some(({ number, phases }) => number && phases.some(({ name, tasks }) => name === 'review' && tasks.some(({ step }) => !step)));
  const proposal = isLeft ? proposalOf(room, known) : null;
  byId('proposal').hidden = !proposal;
  if (!proposal) return;
  const { chatbot, marks } = proposal;
  const text = new Intl.ListFormat(languageTag()).format(marks.map((mark) => `${mark.toLocaleString(languageTag())}/5`));
  const modes = [...new Set(room.steps.filter((step) => step.part === 'opinion' && step.chatbot === chatbot && step.answer && step.mode && known.findings.some(({ id }) => id === topicOfStep(step))).slice(-marks.length).map(({ mode }) => mode!))];
  const isGoingOn = room.status === 'running' || room.status === 'waiting';
  redraw(byId('proposal'), [room.id, proposal, modes, isGoingOn], () => {
    const decide = (change: GuestChange['change'], label: string, className: string): HTMLElement => {
      const button = element('button', className, label);
      button.addEventListener('click', () => {
        for (const item of byId('proposal').querySelectorAll('button')) item.disabled = true;
        sendGuest(room, { chatbot, change, topic: null });
      });
      return button;
    };
    return [
      element('p', '', element('strong', '', t('proposalTitle', nameOf(leadOf(room)), nameOf(chatbot))), ' ', t('proposalText', text), ...(modes.length ? [' ', t('proposalMode', new Intl.ListFormat(languageTag()).format(modes))] : []), ...(isGoingOn ? [' ', t('proposalMeanwhile')] : [])),
      element('div', 'buttons', decide('drop', t('proposalYes', nameOf(chatbot)), 'dark'), decide('keep', t('proposalNo'), 'quiet')),
    ];
  });
}

export function drawResearch(room: Room, drawStep: (step: Step) => HTMLElement): void {
  const all = make(room);
  drawProposal(room, all.known);
  const isYours = isForUser(room);
  // When it starts to wait for the user, it shows what is new, whatever was open. An answer in the talk is not work.
  if (isYours && !waited.has(room.id) && room.steps.at(-1)?.part !== 'chat') for (const choices of [openTab, openTalk]) choices.delete(room.id);
  if (isYours) waited.add(room.id);
  else waited.delete(room.id);
  const tab = openTab.get(room.id) ?? (room.status === 'done' || (isYours && room.pauseReason === 'review' && all.known.findings.length) ? 'report' : 'progress');
  const isMoving = room.status === 'running';
  const isStuck = room.status === 'paused' && !isYours;
  byId('contents').hidden = false;
  redraw(byId('tabs'), [room.id, tab, isMoving, isStuck, isYours, room.status, room.archived], () => ([
    ['progress', t('tabProgress'), isMoving ? 'is-active' : isStuck || isYours ? 'is-held' : ''],
    ['answers', t('tabAnswers'), ''],
    ['report', t(room.status === 'done' ? 'reportFinal' : 'reportSoFar'), ''],
  ] as [Tab, string, string][]).map(([id, name, state]) => choice(id === tab, state, () => {
    openTab.set(room.id, id);
    void redrawRoom();
  }, ...(state ? [element('i', 'mark')] : []), name)));
  byId('now').hidden = tab !== 'progress';
  byId('report-about').hidden = tab !== 'report';
  byId('topics-about').hidden = tab !== 'answers' || room.archived;
  byId('split').hidden = tab === 'progress';
  byId('goes-on-line').hidden = room.archived || room.status === 'done';
  byId<HTMLInputElement>('goes-on').checked = room.stopsEach !== true;
  byId('goes-on-hint').textContent = t(room.stopsEach ? 'goesOnNo' : 'goesOnYes');
  byId('talk').hidden = room.archived;
  if (tab === 'report') drawReport(room, all);
  else {
    const progress = drawProgress(room, all.known, (id, task) => goToAnswer(room.id, id, task));
    if (tab === 'answers') drawAnswers(room, all.known, progress, drawStep);
  }
}

/** Without any topic there is nothing to go on with. */
function allowGo(): void {
  byId<HTMLButtonElement>('talk-go').disabled = !byId('proposed').hidden && !document.querySelector('#proposed-list input:checked');
}

/** At the end, the user marks which of the topics that the lead proposed over the maximum are researched. Returns if there are any. */
export function drawExtra(room: Room | null): boolean {
  const extra = room ? progressOf(room, make(room).known).extra : [];
  byId('proposed').hidden = !extra.length;
  redraw(byId('proposed-list'), [room?.id, extra], () => extra.map(({ id, topic, question }) => {
    const box = Object.assign(element('input'), { type: 'checkbox', value: id, checked: true });
    return element('label', 'check', box, element('span', '', element('strong', '', topic), element('small', '', question)));
  }));
  allowGo();
  return extra.length > 0;
}

/** The talk since the last work: what the lead asked or found, and what was said after it. */
export function drawTalk(room: Room, growing: (step: Step) => string | undefined): void {
  const lead = leadOf(room);
  const work = lastWork(room);
  const last = room.steps.findLast((step) => step.part && step.part !== 'opinion');
  const isFree = isForUser(room) || !isActive(room);
  const asks = room.pauseReason === 'questions' && room.status === 'paused';
  const from = room.steps.findLast((step) => step.part !== 'chat' && step.answer !== null)?.turn ?? 0;
  const problems = isForUser(room) && work ? allProblems(room, work) : [];

  redraw(byId('talk-title'), [lead, last?.chatId], () => {
    const link = element('a', '', awayIcon());
    if (last?.chatId) Object.assign(link, { href: CHATBOTS.find((item) => item.id === lead)!.chatUrl(last.chatId), target: '_blank', title: t('openChat') });
    link.setAttribute('aria-label', t('openChat'));
    return [bubble(lead), new Text(t('researchTalk', nameOf(lead))), ...(last?.chatId ? [link] : [])];
  });
  const says = (room.says ?? []).filter(({ turn }) => turn >= from);
  const talk = room.steps.filter((step) => step.part === 'chat' && step.turn > from);
  const answers = [...talk.map((step) => step.answer ?? growing(step) ?? '…')];
  const wasAsked = byId('talk-log').childElementCount;
  const first = asks && work ? textOf(sectionsOf(room, work).get('QUESTIONS'))
    : isFree && work?.answer ? [sectionsOf(room, work).get('REPLY'), sectionsOf(room, work).get('SUMMARY')].filter(Boolean).join('\n\n') : '';
  redraw(byId('talk-log'), [room.id, first, says, answers, problems, room.asks], () => {
    const mine = (text: string): HTMLElement => element('div', 'mine', element('strong', '', t('researchYou')), drawMarkdown(text));
    const theirs = (text: string): HTMLElement => element('div', '', drawMarkdown(text));
    const at = [from, ...talk.map(({ turn }) => turn)];
    return [
      ...(first ? [theirs(first)] : []),
      ...(problems.length ? [theirs(`${t('researchProblems')}\n\n${problems.map((item) => `- ${item}`).join('\n')}`)] : []),
      ...at.flatMap((turn, index) => {
        const said = says.find((item) => item.turn === turn);
        return [
          ...(index ? [theirs(answers[index - 1]!)] : []),
          ...(said?.extra ?? []).map(theirs),
          ...(said?.unread && last?.chatId ? [element('div', 'hint', t('researchUnread'))] : []),
          ...(said?.text ? [mine(said.text)] : []),
        ];
      }),
      ...(room.asks ? [mine(room.asks)] : []),
    ];
  });
  // A new message is at the end.
  if (byId('talk-log').childElementCount > wasAsked && wasAsked) byId('talk-log').scrollTop = byId('talk-log').scrollHeight;

  const isOpen = openTalk.get(room.id) ?? asks;
  byId('talk-more').hidden = !isOpen;
  byId('talk').classList.toggle('folded', !isOpen);
  const arrow = byId('talk-open');
  arrow.setAttribute('aria-expanded', String(isOpen));
  arrow.setAttribute('aria-label', t(isOpen ? 'talkClose' : 'talkOpen'));
  arrow.title = t(isOpen ? 'talkClose' : 'talkOpen');
  redraw(byId('talk-face'), lead, () => [bubble(lead)]);
  const when = whenHeard(room);
  const about = isFree ? t(asks ? 'talkAnswer' : 'talkAbout', nameOf(lead)) : t('talkBusy', nameOf(lead));
  byId<HTMLTextAreaElement>('talk-text').placeholder = about;
  byId('talk-text').setAttribute('aria-label', about);
  byId('talk-hint').textContent = asks ? t('researchTalkQuestions') : isFree ? t('researchTalkHint') : `${when} ${t(room.stopsEach ? 'waitsThenYou' : 'waitsThenOn')}`;
  byId('talk-wait').hidden = !room.asks;
  byId('talk-wait-when').textContent = when;
  byId('talk-wait-text').textContent = room.asks ?? '';
  // A message without an answer is asked again, so its topic did not start.
  const started = startedTopics({ ...room, steps: room.steps.filter(isAnswered) }).length;
  redraw(byId('more-count'), [room.id, started], () => topicChoices(USUAL_MORE, 0));
}

export function setUpResearch(openRoom: () => string | null, draw: () => Promise<unknown>, shown: () => Room | null): void {
  redrawRoom = draw;
  setUpMap(draw, shown);
  // The time that is left.
  setInterval(() => {
    if (!byId('now').hidden) void draw();
  }, 30_000);
  const text = byId<HTMLTextAreaElement>('talk-text');
  const say = (kind: 'chat' | 'go'): void => {
    const id = openRoom();
    if (!id || (kind === 'chat' && !text.value.trim())) return text.focus();
    const about = { order: 'say', id, text: text.value } as const;
    const topics = byId('proposed').hidden ? null : [...document.querySelectorAll<HTMLInputElement>('#proposed-list input:checked')].map(({ value }) => value);
    const more = topics ? { topics } : byId('more-topics').hidden ? {} : { more: Number(byId<HTMLSelectElement>('more-count').value) };
    const isBusy = byId('talk-go').hidden;
    void chrome.runtime.sendMessage((kind === 'chat' ? { ...about, kind } : { ...about, kind, ...more }) satisfies RoomOrder);
    text.value = '';
    // The answer comes there. What has to wait is shown over the box.
    openTalk.set(id, kind === 'chat' && !isBusy);
    void draw();
  };
  byId('talk-open').addEventListener('click', () => {
    const id = openRoom();
    if (!id) return;
    openTalk.set(id, byId('talk-more').hidden !== false);
    void draw();
  });
  byId('talk').addEventListener('submit', (event) => {
    event.preventDefault();
    say('chat');
  });
  byId('talk-go').addEventListener('click', () => say('go'));
  text.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    say('chat');
  });
  const send = (order: (id: string) => RoomOrder): void => {
    const id = openRoom();
    if (id) void chrome.runtime.sendMessage(order(id));
  };
  byId('goes-on').addEventListener('change', (event) => send((id) => ({ order: 'stops-each', id, on: !(event.target as HTMLInputElement).checked })));
  byId('most-topics').addEventListener('change', (event) => send((id) => ({ order: 'most-topics', id, most: Number((event.target as HTMLSelectElement).value) })));
  byId('proposed-none').addEventListener('click', () => send((id) => ({ order: 'leave-topics', id })));
  byId('proposed-list').addEventListener('change', allowGo);
  byId('talk-drop').addEventListener('click', () => send((id) => ({ order: 'asks', id, text: '' })));
  byId('talk-edit').addEventListener('click', () => {
    text.value = [shown()?.asks, text.value].filter(Boolean).join('\n\n');
    send((id) => ({ order: 'asks', id, text: '' }));
    text.focus();
  });
  const topic = byId<HTMLTextAreaElement>('new-topic-text');
  const openTopic = (isOpen: boolean): void => {
    byId('new-topic').hidden = !isOpen;
    byId('add-topic').setAttribute('aria-expanded', String(isOpen));
    if (isOpen) topic.focus();
  };
  byId('add-topic').addEventListener('click', () => openTopic(byId('new-topic').hidden !== false));
  byId('new-topic').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!topic.value.trim()) return topic.focus();
    send((id) => ({ order: 'topic', id, text: topic.value }));
    topic.value = '';
    openTopic(false);
  });
}
