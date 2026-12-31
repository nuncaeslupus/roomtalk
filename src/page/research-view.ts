/** A research in the page: its progress, the report so far, and the talk with the lead. */
import { knownOf } from '../core/research/checks.ts';
import { leadOf, startedTopics, textOf, sectionsOf, topicOfStep, type Research } from '../core/research/research.ts';
import { reportOf, reportParts, type ReportPart } from '../core/research/report.ts';
import { sourceName, sourceOf } from '../core/research/source.ts';
import { isActive, isAnswered, type ResearchPart, type Room, type Step } from '../core/room.ts';
import { allProblems, lastWork } from '../core/tools/research.ts';
import { CHATBOTS, nameOf } from '../shared/chatbots.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { awayIcon, bubble, byId, element, offerFile, redraw } from './dom.ts';
import { drawMarkdown, drawSafe } from './markdown.ts';
import { drawProgress, setUpMap, stageName, STATE_TEXT } from './progress-view.ts';
import { isForUser } from './status.ts';

const PART_TEXT: Record<ResearchPart, MessageKey> = {
  intake: 'researchQuestions', plan: 'researchPlan', brief: 'researchBrief', study: 'researchStudy', opinion: 'researchOpinion', review: 'researchReview',
  fix: 'researchCheck', chat: 'researchAnswerYou', direct: 'researchDirections', synthesis: 'researchSynthesis',
};
const MORE = [0, 1, 2, 3, 5, 8, 12];
const USUAL_MORE = 3;

export const stepTitle = (step: Step): string => `${nameOf(step.chatbot)}${step.part ? ` · ${t(PART_TEXT[step.part])}` : ''}`;

interface Made {
  key: string;
  known: Research;
  source: string;
  parts: ReportPart[];
}
let made: Made | null = null;

/** The document takes a moment to make, so it is made again only when an answer or the user changed it. */
function make(room: Room): Made {
  const key = JSON.stringify([room.id, room.says, room.steps.map((step) => [step.turn, step.answer?.length])]);
  if (made?.key === key) return made;
  const known = knownOf(room);
  const source = sourceOf(known, room.language);
  made = { key, known, source, parts: known.version === '0' ? [] : reportParts(known, source, room.language) };
  offerFile('file-text', `${sourceName(known).replace(/-source\.md$/, '')}.html`, reportOf(known, source, room.language));
  offerFile('file-source', sourceName(known), source);
  return made;
}

type Tab = 'progress' | 'report';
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
const WORK = ['Adopted Rules', 'Discarded Alternatives', 'Session Notes', 'Reasoning Journey', 'References'];
const PROJECT = ['Project Specification', 'Open Research Queue', 'Research Tracker', 'Changelog'];

/** A line of the list at the side. */
function choice(isChosen: boolean, className: string, go: () => void, ...content: (Node | string)[]): HTMLElement {
  const button = element('button', className, ...content);
  if (isChosen) button.setAttribute('aria-current', 'true');
  button.addEventListener('click', go);
  return button;
}

/** With many lines, the one that is open can be far down in its list. */
function showChosen(before: string | undefined): void {
  const line = byId('topics').querySelector<HTMLElement>('[aria-current]');
  if (line && line.textContent !== before) byId('topics').scrollTop = line.offsetTop - byId('topics').offsetTop - 60;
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
  const when = new Intl.DateTimeFormat(chrome.i18n.getUILanguage(), { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(day);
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
    ['reportKnown', parts.filter(({ name }) => !WORK.includes(name) && !PROJECT.includes(name))],
    ['reportHow', parts.filter(({ name }) => WORK.includes(name))],
    ['reportProject', parts.filter(({ name }) => PROJECT.includes(name))],
  ];
  byId('topics').hidden = false;
  const before = byId('topics').querySelector('[aria-current]')?.textContent;
  redraw(byId('topics'), [room.id, 'report', part.id, parts.map(({ title }) => title)], () => groups.filter(([, items]) => items.length).flatMap(([name, items]) => [
    element('h3', '', t(name)), ...items.map((item) => choice(item === part, 'part', () => go(item.id), element('span', '', ...drawSafe(item.title).childNodes))),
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

/** The answers of a stage, one below the other. Those who work at the same time leave from the one before and meet in the next. */
function drawTree(room: Room, steps: Step[], drawStep: (step: Step) => HTMLElement): HTMLElement[] {
  const drawn: HTMLElement[] = [];
  for (const step of steps) {
    const said = step.part === 'chat' && room.says?.findLast(({ turn }) => turn < step.turn)?.text;
    if (said) drawn.push(element('article', 'card', element('h2', '', t('researchYou')), drawMarkdown(said)));
    if (step.part === 'study' || step.part === 'opinion') {
      if (drawn.at(-1)?.className !== 'fork') drawn.push(element('div', 'fork'));
      drawn.at(-1)!.append(element('div', 'limb', drawStep(step)));
    } else drawn.push(drawStep(step));
  }
  return drawn;
}

function drawStages(room: Room, known: Research, drawStep: (step: Step) => HTMLElement): void {
  const go = (id: string, step?: Step): void => {
    openStage.set(room.id, id);
    void redrawRoom().then(() => {
      const card = step && document.querySelector(`[data-step="${CSS.escape(`${room.id}-${step.turn}`)}"]`);
      card?.scrollIntoView({ block: 'start' });
    });
  };
  const wanted = openStage.get(room.id);
  const usual = room.steps.findLast((step) => step.part !== 'chat');
  const isKnown = wanted && (wanted === 'plan' || wanted === 'end' || [...known.findings, ...known.queue].some(({ id }) => id === wanted));
  const chosen = isKnown ? wanted : usual?.chat.startsWith('end-') ? 'end' : (usual && topicOfStep(usual)) ?? 'plan';
  const { stages, extra } = drawProgress(room, known, isKnown ? wanted : undefined, go);
  byId('topics').hidden = false;
  const before = byId('topics').querySelector('[aria-current]')?.textContent;
  const topics = [...stages.map((stage) => ({ id: stage.id, name: stage.topic?.topic ?? stageName(stage), number: stage.number, state: stage.state })), ...extra.map(({ id, topic }) => ({ id, name: topic, number: 0, state: 'extra' as const }))];
  redraw(byId('topics'), [room.id, chosen, topics, room.limits.rounds], () => [
    element('p', 'hint', t('topicsWhy', nameOf(leadOf(room)), String(room.limits.rounds))),
    ...topics.map(({ id, name, number, state }) => {
      const line = choice(id === chosen, `is-${state === 'extra' ? 'left' : state}`, () => go(id), element('i', 'mark'), element('span', '', number ? `${number}. ${name}` : name), element('small', '', t(state === 'extra' ? 'topicExtra' : STATE_TEXT[state])));
      line.title = name;
      return line;
    }),
  ]);
  showChosen(before);
  const steps = room.steps.filter((step) => (chosen === 'plan' ? step.chat === 'plan' : chosen === 'end' ? step.chat.startsWith('end-') : topicOfStep(step) === chosen));
  redraw(byId('steps'), [room.id, chosen, room.status, known.version, steps.map((step) => [step.turn, step.answer, step.chatId, step.problem, step.queued])], () => {
    const finding = known.findings.find((item) => item.id === chosen);
    const topic = finding ?? known.queue.find((item) => item.id === chosen);
    return [
      ...(chosen === 'plan' ? [element('article', 'card', element('h2', '', t('yourQuestion')), drawMarkdown(room.question))] : []),
      ...(topic ? [element('article', 'card', element('h2', '', topic.topic), drawMarkdown(finding ? `${topic.question}\n\n**${finding.finding}**\n\n${known.changes.find(({ version }) => version === finding.version)?.summary ?? ''}` : topic.question))] : []),
      ...drawTree(room, steps, drawStep),
      ...(finding ? [element('p', 'topic-end', element('span', 'is-done', element('i', 'mark'), t('topicEnd', String(topics.find(({ id }) => id === chosen)!.number))))] : []),
      ...(steps.length ? [] : [element('p', 'hint', t(topics.find(({ id }) => id === chosen)?.state === ('extra' as string) ? 'topicExtraAbout' : chosen === 'end' ? 'endPending' : 'researchPending'))]),
    ];
  });
}

export function drawResearch(room: Room, drawStep: (step: Step) => HTMLElement): void {
  const all = make(room);
  const isYours = isForUser(room);
  // When it starts to wait for the user, the talk opens, whatever was open.
  if (isYours && !waited.has(room.id)) for (const choices of [openTab, openTalk]) choices.delete(room.id);
  if (isYours) waited.add(room.id);
  else waited.delete(room.id);
  const tab = openTab.get(room.id) ?? (room.status === 'done' || (isYours && room.pauseReason === 'review' && all.known.findings.length) ? 'report' : 'progress');
  const isMoving = room.status === 'running';
  const isStuck = room.status === 'paused' && !isYours;
  byId('contents').hidden = false;
  redraw(byId('contents'), [room.id, tab, isMoving, isStuck, isYours, room.status, room.archived], () => ([
    ['progress', t('tabProgress'), isMoving ? 'is-active' : isStuck || isYours ? 'is-held' : ''],
    ['report', t(room.status === 'done' ? 'reportFinal' : 'reportSoFar'), ''],
  ] as [Tab, string, string][]).map(([id, name, state]) => choice(id === tab, state, () => {
    openTab.set(room.id, id);
    void redrawRoom();
  }, ...(state ? [element('i', 'mark')] : []), name)));
  byId('now').hidden = tab !== 'progress';
  byId('report-about').hidden = tab !== 'report';
  byId('talk').hidden = room.archived;
  if (tab === 'report') drawReport(room, all);
  else drawStages(room, all.known, drawStep);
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

  const isOpen = openTalk.get(room.id) ?? (isForUser(room) || room.status === 'stopped');
  byId('talk-more').hidden = !isOpen;
  byId('talk').classList.toggle('folded', !isOpen);
  const arrow = byId('talk-open');
  arrow.setAttribute('aria-expanded', String(isOpen));
  arrow.setAttribute('aria-label', t(isOpen ? 'talkClose' : 'talkOpen'));
  arrow.title = t(isOpen ? 'talkClose' : 'talkOpen');
  redraw(byId('talk-face'), lead, () => [bubble(lead)]);
  const about = t(asks ? 'talkAnswer' : 'talkAbout', nameOf(lead));
  byId<HTMLTextAreaElement>('talk-text').placeholder = about;
  byId('talk-text').setAttribute('aria-label', about);
  byId('talk-hint').textContent = t(asks ? 'researchTalkQuestions' : isFree ? 'researchTalkHint' : 'researchTalkBusy');
  byId<HTMLInputElement>('stops-each').checked = room.stopsEach === true;
  byId('talk-go').hidden = !isFree;
  byId('talk-go').textContent = t(asks ? 'researchBegin' : 'researchGoOn');
  byId('more-topics').hidden = !isFree || asks;
  // A message without an answer is asked again, so its topic did not start.
  const started = startedTopics({ ...room, steps: room.steps.filter(isAnswered) }).length;
  const left = Math.max(0, room.limits.rounds - started);
  const usual = room.status === 'done' ? USUAL_MORE : left;
  redraw(byId('more-count'), [room.id, room.status, started, usual], () =>
    [...new Set([...MORE, usual])].sort((a, b) => a - b).map((count) => new Option(String(count), String(count), count === usual, count === usual)));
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
    const more = Number(byId<HTMLSelectElement>('more-count').value);
    void chrome.runtime.sendMessage((kind === 'chat' ? { ...about, kind } : { ...about, kind, more }) satisfies RoomOrder);
    text.value = '';
    // The answer comes there.
    openTalk.set(id, kind === 'chat');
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
  byId('stops-each').addEventListener('change', (event) => {
    const id = openRoom();
    if (id) void chrome.runtime.sendMessage({ order: 'stops-each', id, on: (event.target as HTMLInputElement).checked } satisfies RoomOrder);
  });
}
