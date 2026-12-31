/** A research in the page: its contents, the report or the messages of each topic, and the talk with the lead. */
import { knownOf } from '../core/research/checks.ts';
import { leadOf, readResearch, startedTopics, textOf, sectionsOf, topicOfStep, type Research } from '../core/research/research.ts';
import { reportOf, reportParts, type ReportPart } from '../core/research/report.ts';
import { sourceName, sourceOf } from '../core/research/source.ts';
import { isActive, isAnswered, type ResearchPart, type Room, type Step } from '../core/room.ts';
import { allProblems, lastWork } from '../core/tools/research.ts';
import { CHATBOTS, nameOf, type ChatbotId } from '../shared/chatbots.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { awayIcon, bubble, byId, element, offerFile, redraw } from './dom.ts';
import { drawMarkdown, drawSafe } from './markdown.ts';
import { isForUser } from './status.ts';

const PART_TEXT: Record<ResearchPart, MessageKey> = {
  intake: 'researchQuestions', plan: 'researchPlan', brief: 'researchBrief', study: 'researchStudy', opinion: 'researchOpinion', review: 'researchReview',
  fix: 'researchCheck', chat: 'researchAnswerYou', direct: 'researchDirections', synthesis: 'researchSynthesis',
};
const STATE_TEXT: Record<string, MessageKey> = { done: 'researchStateDone', active: 'researchStateNow', held: 'researchStateHeld', left: 'researchStateLeft' };
const MORE = [0, 1, 2, 3, 5, 8, 12];
const USUAL_MORE = 3;

export const stepTitle = (step: Step): string => `${nameOf(step.chatbot)}${step.part ? ` · ${t(PART_TEXT[step.part])}` : ''}`;

/** One phase of the work: who does it, and what each one is asked for. */
interface Phase {
  name: MessageKey;
  tasks: { chatbot: ChatbotId; step: Step | undefined }[];
}

/** Every phase of what is being done now, also those to come. */
function phasesOf(room: Room): Phase[] {
  const lead = leadOf(room);
  const last = room.steps.findLast((step) => step.part !== 'chat' && step.part !== 'direct');
  const topic = last && topicOfStep(last);
  const steps = topic ? room.steps.filter((step) => topicOfStep(step) === topic) : room.steps.filter((step) => step.chat === last?.chat);
  // The last correction is what the lead does now.
  const find = (part: ResearchPart, chatbot = lead): Step | undefined => {
    const step = steps.findLast((item) => item.part === part && item.chatbot === chatbot);
    const next = step && steps.slice(steps.indexOf(step) + 1).find((item) => item.chat === step.chat && item.part !== 'chat');
    return next?.part === 'fix' ? steps.findLast((item) => item.part === 'fix') : step;
  };
  const phase = (name: MessageKey, part: ResearchPart): Phase => ({ name, tasks: [{ chatbot: lead, step: find(part) }] });
  if (last?.part === 'synthesis') return [phase('researchSynthesis', 'synthesis')];
  if (!topic) return [...(room.asksFirst ? [phase('researchQuestions', 'intake')] : []), phase('researchPlan', 'plan')];
  const everyone = [{ chatbot: lead, step: find('study') }, ...room.chatbots.slice(1).map((chatbot) => ({ chatbot, step: find('opinion', chatbot) }))];
  return [phase('researchBrief', 'brief'), { name: 'researchEveryone', tasks: everyone }, phase('researchReview', 'review')];
}

const minutesOf = (step: Step): string => {
  const minutes = Math.floor(((step.endedAt ? Date.parse(step.endedAt) : Date.now()) - Date.parse(step.startedAt)) / 60_000);
  return minutes < 1 ? t('researchJustNow') : t('researchMinutes', String(minutes));
};

/** What happens now, in one look: the topic, its phases, and who is working. */
export function drawNow(room: Room): void {
  const box = byId('now');
  box.hidden = !isActive(room) || isForUser(room);
  if (box.hidden) return;
  const isMoving = room.status === 'running' || room.status === 'waiting';
  const stateOf = (step: Step | undefined): string => (!step ? 'left' : isAnswered(step) ? 'done' : !isMoving || step.problem ? 'held' : step.queued ? 'left' : 'active');
  const phases = phasesOf(room).map(({ name, tasks }) => {
    const all = tasks.map(({ chatbot, step }) => ({ chatbot, state: stateOf(step), about: !step ? '' : step.queued ? t('researchQueued') : minutesOf(step) }));
    const first = ['active', 'held', 'left'].find((state) => all.some((item) => item.state === state)) ?? 'done';
    // Between two steps nobody is at it.
    return { name, tasks: all, state: first };
  });
  const isTopic = Boolean(startedTopics(room).length && phases.length === 3);
  const known = readResearch(room);
  const done = known.findings.length;
  const total = Math.max(done, Math.min(room.limits.rounds, done + known.queue.length));
  const busy = phases.flatMap(({ tasks }) => tasks.filter(({ state }) => state === 'active').map(({ chatbot }) => nameOf(chatbot)));
  const names = new Intl.ListFormat(chrome.i18n.getUILanguage()).format(busy);
  const says = busy.length ? t(busy.length > 1 ? 'researchAreWorking' : 'researchIsWorking', names) : isMoving ? t('researchNobody') : t('researchHeld');
  redraw(box, [room.id, phases, done, total, says], () => {
    const count = total ? [element('p', 'count', t('researchDone', String(done), String(total))), Object.assign(element('progress'), { max: total, value: done })] : [];
    return [
      element('h2', '', isTopic ? progressOf(room) : t(phases.at(-1)!.name)),
      element('p', '', says),
      element('ol', 'flow', ...phases.map(({ name, state, tasks }) => element('li', `is-${state}`, element('strong', '', t(name)), ...tasks.map((task) => {
        const line = element('p', `is-${task.state}`, element('i', 'mark'), bubble(task.chatbot), nameOf(task.chatbot));
        if (task.state === 'active') line.append(element('span', 'typing', element('i'), element('i'), element('i')));
        if (task.about) line.append(element('small', '', task.about));
        return line;
      })))),
      ...count,
    ];
  });
}

/** How far it is, in words: "Topic 2 of 5: …". */
function progressOf(room: Room): string {
  const started = startedTopics(room);
  const last = started.at(-1);
  const { queue, findings } = readResearch(room);
  if (!last) return t('researchPlanning');
  const topic = [...queue, ...findings].find((item) => item.id === last.id);
  // The lead can add topics on the way, so the total can change.
  const total = Math.min(room.limits.rounds, findings.length + queue.length);
  return t('researchTopic', String(started.length), String(Math.max(total, started.length)), topic?.topic ?? last.id);
}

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

/** What is open in each room: `report`, `plan`, or the name of a topic. */
const open = new Map<string, string>();
const openTab = new Map<string, string>();

function openPlace(room: Room, part: ReportPart, id: string): void {
  open.set(room.id, 'report');
  openTab.set(room.id, part.id);
  void redrawRoom().then(() => document.getElementById(id)?.scrollIntoView());
}

let redrawRoom: () => Promise<unknown> = () => Promise.resolve();

function drawReport(room: Room, { parts }: Made): HTMLElement[] {
  const part = parts.find(({ id }) => id === openTab.get(room.id)) ?? parts[0];
  if (!part) return [element('p', 'hint', t('researchNoReport'))];
  const tabs = parts.map((item) => {
    const button = element('button', '', ...drawSafe(item.title).childNodes);
    if (item === part) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => {
      openTab.set(room.id, item.id);
      void redrawRoom();
    });
    return button;
  });
  const text = drawSafe(part.body);
  text.addEventListener('click', (event) => {
    const link = (event.target as HTMLElement).closest('a[href^="#"]');
    if (!link) return;
    // The address of this page says which room is open.
    event.preventDefault();
    const id = link.getAttribute('href')!.slice(1);
    const place = parts.find(({ body }) => body.includes(`id="${id}"`));
    if (place) openPlace(room, place, id);
  });
  return [element('article', 'card report', element('div', 'report-tabs', ...tabs), text)];
}

export function drawResearch(room: Room, drawStep: (step: Step) => HTMLElement): void {
  const { known, ...rest } = make(room);
  const started = startedTopics(room);
  const isDone = (id: string): boolean => known.findings.some((item) => item.id === id);
  const current = started.findLast(({ id }) => !isDone(id))?.id;
  const topics = [...known.findings, ...started.flatMap(({ id }) => known.queue.filter((item) => item.id === id)), ...known.queue.filter((item) => !started.some(({ id }) => id === item.id))]
    .map(({ id, topic }) => ({ id, topic, state: isDone(id) ? 'done' : id !== current ? 'left' : room.status === 'running' || room.status === 'waiting' ? 'active' : 'held' }));
  const hasEnd = room.steps.some((step) => step.chat.startsWith('end-'));
  const isTopic = (id: string | undefined): boolean => topics.some((item) => item.id === id);
  const wanted = open.get(room.id);
  const isPlace = wanted === 'plan' || (wanted === 'report' && known.version !== '0') || (wanted === 'end' && hasEnd) || isTopic(wanted);
  // Without a choice of the user: what is being worked on, and the report when nothing is.
  const chosen = isPlace ? wanted! : known.version === '0' ? 'plan' : isActive(room) && !isForUser(room) && current ? current : 'report';
  const go = (id: string): void => {
    open.set(room.id, id);
    void redrawRoom();
  };
  const choice = (id: string, isChosen: boolean, className: string, ...content: (Node | string)[]): HTMLElement => {
    const button = element('button', className, ...content);
    if (isChosen) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => go(id));
    return button;
  };
  byId('contents').hidden = false;
  redraw(byId('contents'), [room.id, chosen, topics.length, known.version, current, hasEnd], () => [
    ...(known.version === '0' ? [] : [choice('report', chosen === 'report', '', t('researchReport'), element('small', '', t('researchReportVersion', known.version)))]),
    ...(topics.length ? [choice(current ?? topics[0]!.id, isTopic(chosen), '', t('researchTopicList'), element('small', '', String(topics.length)))] : []),
    ...(hasEnd ? [choice('end', chosen === 'end', '', t('researchSynthesis'))] : []),
    choice('plan', chosen === 'plan', '', t('researchPlan')),
  ]);
  byId('topics').hidden = !isTopic(chosen);
  const before = byId('topics').querySelector('[aria-current]')?.textContent;
  redraw(byId('topics'), [room.id, chosen, topics], () => topics.map(({ id, topic, state }) =>
    choice(id, id === chosen, `is-${state}`, element('i', 'mark'), element('small', '', id), element('span', '', topic), element('small', '', t(STATE_TEXT[state]!)))));
  const line = byId('topics').querySelector<HTMLElement>('[aria-current]');
  // With many topics, the one that is open can be far down in its list.
  if (line && line.textContent !== before) byId('topics').scrollTop = line.offsetTop - byId('topics').offsetTop - 40;
  const steps = room.steps.filter((step) => (chosen === 'plan' ? step.chat === 'plan' : chosen === 'end' ? step.chat.startsWith('end-') : topicOfStep(step) === chosen));
  const content = chosen === 'report' ? [known.version, openTab.get(room.id), rest.key] : [room.status, steps.map((step) => [step.turn, step.answer, step.chatId])];
  redraw(byId('steps'), [room.id, chosen, content], () => {
    if (chosen === 'report') return drawReport(room, { known, ...rest });
    const finding = known.findings.find((item) => item.id === chosen);
    const topic = finding ?? known.queue.find((item) => item.id === chosen);
    return [
      ...(topic ? [element('article', 'card', element('h2', '', topic.topic), drawMarkdown(finding ? `${topic.question}\n\n**${finding.finding}**\n\n${known.changes.find(({ version }) => version === finding.version)?.summary ?? ''}` : topic.question))] : []),
      ...steps.flatMap((step) => {
        const said = step.part === 'chat' && room.says?.findLast(({ turn }) => turn < step.turn)?.text;
        return [...(said ? [element('article', 'card', element('h2', '', t('researchYou')), drawMarkdown(said))] : []), drawStep(step)];
      }),
      ...(steps.length ? [] : [element('p', 'hint', t('researchPending'))]),
    ];
  });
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

  byId('talk').hidden = room.archived;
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

export function setUpResearch(openRoom: () => string | null, draw: () => Promise<unknown>): void {
  redrawRoom = draw;
  // The minutes of who is working.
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
  };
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
