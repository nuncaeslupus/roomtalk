import { authorsOf, letterOf, nameOf, orderedSteps, roomToMarkdown } from '../core/export.ts';
import { isActive, type PauseReason, type Room, type Step } from '../core/room.ts';
import { isSafe, storageState } from '../core/saver.ts';
import { isWhole, roomTitle } from '../core/title.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { ChatEvent, RoomOrder } from '../shared/messages.ts';
import { awayIcon, bubble, byId, element, offerFile, redraw, toolIcon } from './dom.ts';
import { readable } from '../core/research/sections.ts';
import { drawMarkdown } from './markdown.ts';
import { progressAddress } from '../core/saver.ts';
import { drawLive, hearLive } from './progress-view.ts';
import { drawResearch, drawTalk, setUpResearch, stepTitle } from './research-view.ts';
import { readRoom, readyRoom } from './texts.ts';
import { explainPause, isForUser, problemStep, shortStatus, toolName } from './status.ts';

const keyOf = (room: string, turn: number): string => `${room}-${turn}`;

/** Answers that are being written now, as far as they go. */
const growing = new Map<string, string>();

/** Which answers are folded, while this page is open. */
const folded = new Set<string>();
/** A research has many long answers, so each one starts folded: these were already drawn. */
const drawnOnce = new Set<string>();

function fold(card: HTMLElement, isFolded: boolean): void {
  const arrow = card.querySelector('.fold');
  if (!arrow) return;
  const key = card.dataset.step!;
  if (isFolded) folded.add(key);
  else folded.delete(key);
  card.classList.toggle('folded', isFolded);
  arrow.setAttribute('aria-expanded', String(!isFolded));
  arrow.setAttribute('aria-label', t(isFolded ? 'unfoldAnswer' : 'foldAnswer'));
  (arrow as HTMLElement).title = t(isFolded ? 'unfoldAnswer' : 'foldAnswer');
  showFoldAll();
}

/** With several answers, one button folds or unfolds all of them. */
function showFoldAll(): void {
  const cards = [...document.querySelectorAll<HTMLElement>('#steps .answer:has(.fold)')];
  byId('fold-all').hidden = cards.length < 3 || byId('steps').className === 'research';
  byId('fold-all').textContent = t(cards.every((card) => card.matches('.folded')) ? 'unfoldAll' : 'foldAll');
}

let shown: Room | null = null;
const growingOf = (step: Step): string | undefined => shown ? growing.get(keyOf(shown.id, step.turn)) : undefined;
const redrawTalk = (): void => {
  if (shown?.tool === 'research') drawTalk(shown, growingOf);
};

/** Draws in its card what a chatbot has written so far. */
function showGrowing(event: ChatEvent): void {
  hearLive(event);
  if (shown?.tool === 'research' && shown.id === event.room && !byId('now').hidden) drawLive(shown);
  if (event.event !== 'growing') return;
  const key = keyOf(event.room, event.turn);
  growing.set(key, event.text);
  const card = document.querySelector(`[data-step="${CSS.escape(key)}"]`);
  // The lead answers the user in their talk.
  redrawTalk();
  if (!card) return;
  // An answer that is complete has its arrow already.
  if (!card || card.querySelector('.fold')) return;
  card.querySelector('.text')?.remove();
  card.append(drawMarkdown(shown?.tool === 'research' ? readable(event.text) : event.text));
}

/** For who sees nothing move: the tab of the chatbot, and a way to load it again. */
function tabButtons(room: Room, step: Step): HTMLElement {
  const tab = room.tabs[step.chat];
  const see = element('button', 'quiet', t('openTab', nameOf(step.chatbot)));
  see.addEventListener('click', () => void chrome.tabs.update(tab!, { active: true }));
  const look = element('button', 'quiet', t('reloadTab'));
  look.title = t('lookAgainAbout');
  look.addEventListener('click', () => {
    look.disabled = true;
    void chrome.runtime.sendMessage({ order: 'look', id: room.id, turn: step.turn } satisfies RoomOrder);
  });
  return element('div', 'buttons', ...(tab === undefined ? [] : [see, ...(room.status === 'running' && step.chatId ? [look] : [])]));
}

function drawStep(room: Room, step: Step): HTMLElement {
  const title = element('h2', '', bubble(step.chatbot), room.tool === 'research' ? stepTitle(step) : step.authors ? t(room.tool === 'compare' ? 'evaluatorTitle' : 'conclusionTitle', nameOf(step.chatbot)) : nameOf(step.chatbot));
  if (room.tool === 'conversation' && !step.authors) title.append(element('span', 'hint', t('roomRound', String(step.round))));
  // The judge speaks of answers A and B: say here which one this is.
  const letter = letterOf(room, step);
  if (letter) title.append(element('span', 'hint', t('answerLetter', letter)));
  if (step.chatId && step.answer !== null) {
    const link = element('a', '', awayIcon());
    link.title = t('openChat');
    link.setAttribute('aria-label', t('openChat'));
    link.href = CHATBOTS.find((item) => item.id === step.chatbot)!.chatUrl(step.chatId);
    link.target = '_blank';
    title.append(link);
  }
  const key = keyOf(room.id, step.turn);
  const card = element('article', step.authors ? 'card answer yellow' : 'card answer', title);
  card.dataset.step = key;
  if (step.authors) card.append(element('p', 'hint', authorsOf(step)));
  const waiting = room.status === 'running' ? t('stepWaiting') : t('stepNoAnswer');
  if (step.answer === null) {
    const text = room.status === 'running' ? growing.get(key) : undefined;
    card.append(element('p', 'hint', step.queued ? t('researchQueued') : waiting), ...(room.tool === 'research' ? [tabButtons(room, step)] : []), ...(text ? [drawMarkdown(room.tool === 'research' ? readable(text) : text)] : []));
    return card;
  }
  growing.delete(key);
  if (room.tool === 'research' && !drawnOnce.has(key)) folded.add(key);
  drawnOnce.add(key);
  const text = drawMarkdown(room.tool === 'research' ? readable(step.answer) : step.answer);
  // Folded, a card says how its answer starts.
  card.append(element('p', 'preview hint', text.textContent.trim().slice(0, 200)), text);
  const arrow = element('button', 'fold');
  arrow.addEventListener('click', () => fold(card, !folded.has(key)));
  title.append(arrow);
  // All of its title opens it, as in a mail.
  title.addEventListener('click', ({ target }) => {
    if (!(target as Element).closest('a, button')) fold(card, !folded.has(key));
  });
  fold(card, folded.has(key));
  return card;
}

async function saveText(room: Room): Promise<MessageKey | null> {
  if (room.steps.length === 0) return null;
  if (await isSafe(room.id)) return 'savedInDrive';
  return (await storageState()).connected ? 'savingInDrive' : 'savedNowhere';
}

/** Problems that a page loaded again can solve. */
const LOOKS: PauseReason[] = ['no-code', 'unknown', 'timeout', 'too-long'];

/** The tab where the user can solve the pause. */
let tabToOpen: number | undefined;

/** Only the last drawing counts: another may have started while this one was reading. */
let drawing = 0;

function showQuestion(room: Room): void {
  byId('room-question').textContent = roomTitle(room);
  redraw(byId('room-tool'), room.tool, () => [toolIcon(room.tool), new Text(toolName(room))]);
  byId('room-tool').className = room.tool;
  byId('whole-question').hidden = room.tool === 'research' || (!room.title && isWhole(room.question));
  if (byId('question-text').textContent !== room.question) byId('question-text').textContent = room.question;
}

/** The room that was open leaves at once, also when the text of this one takes a moment. */
function showReading(room: Room): void {
  showQuestion(room);
  byId('room-status').textContent = t('roomFetching');
  for (const id of ['room-saved', 'room-hint', 'pause', 'stop', 'talk', 'contents', 'topics', 'topics-about', 'now', 'report-about', 'file-text']) byId(id).hidden = true;
  redraw(byId('steps'), [room.id, 'reading'], () => [element('div', 'card answer reading')]);
}

/** The open room, while its last word is not there yet. */
let waitsFor: string | null = null;

/** When the judge or the conclusion arrives, the page goes up to it. */
function showFinalWord(room: Room): void {
  const isThere = room.steps.some((step) => step.authors && step.answer !== null);
  if (isThere && waitsFor === room.id) document.querySelector('#steps .yellow')!.scrollIntoView();
  waitsFor = isThere ? null : room.id;
}

export async function drawRoom(entry: Room, held: Set<ChatbotId>): Promise<void> {
  const mine = ++drawing;
  let room = entry;
  let failed = false;
  if (entry.textAway) {
    if (!readyRoom(entry.id)) showReading(entry);
    const whole = await readRoom(entry).catch(() => null);
    failed = !whole;
    room = whole ? { ...whole, archived: entry.archived } : { ...entry, steps: [] };
  }
  const saved = await saveText(entry);
  if (mine !== drawing) return;
  byId('room-saved').hidden = !saved;
  if (saved) byId('room-saved').textContent = t(saved);
  showQuestion(room);
  byId('room-status').textContent = failed ? t('roomNotFetched') : shortStatus(room, held);
  byId('room-hint').hidden = room.status !== 'running' || room.tool === 'research';
  const steps = byId('steps');
  steps.className = room.tool;
  shown = room;
  const isResearch = room.tool === 'research' && !failed;
  if (!isResearch) for (const id of ['talk', 'contents', 'topics', 'topics-about', 'now', 'report-about']) byId(id).hidden = true;
  steps.hidden = false;
  if (isResearch) {
    drawResearch(room, (step) => drawStep(room, step));
    // The words of the user are kept with the room, also when its text is in the storage.
    drawTalk({ ...room, textAway: false }, growingOf);
  } else redraw(steps, [room.id, room.status, room.steps.map((step) => [step.turn, step.answer, step.chatId])], () => orderedSteps(room).map((step) => drawStep(room, step)));
  showFoldAll();
  showFinalWord(room);

  byId('pause').hidden = room.status !== 'paused' || isForUser(room);
  byId('pause-text').textContent = explainPause(room);
  byId('see-limits').hidden = room.pauseReason !== 'day-limit';
  byId('continue').hidden = room.pauseReason === 'day-limit';
  const step = problemStep(room);
  byId('open-tab').hidden = !step || room.tabs[step.chat] === undefined || room.pauseReason === 'closed';
  if (step) byId('open-tab').textContent = t('openTab', nameOf(step.chatbot));
  tabToOpen = step && room.tabs[step.chat];
  const canLook = Boolean(step?.chatId && step.answer === null && LOOKS.includes(room.pauseReason!));
  byId('look').hidden = !canLook;
  byId('look').dataset.turn = String(step?.turn);
  byId('continue').textContent = t(canLook && room.pauseReason === 'no-code' ? 'useAsIs' : 'roomContinue');
  const follow = isResearch ? await progressAddress(room.id) : null;
  if (mine !== drawing) return;
  byId('follow').hidden = !follow;
  if (follow) byId<HTMLAnchorElement>('follow-link').href = follow;

  byId('stop').hidden = !isActive(room);
  byId('archive').hidden = isActive(room) || room.archived;
  byId('restore').hidden = !room.archived;
  const hasAnswers = room.steps.some((step) => step.answer !== null);
  byId('file-text').hidden = byId('file-data').hidden = !hasAnswers;
  byId('file-source').hidden = !hasAnswers || !isResearch;
  byId('more').hidden = isActive(room) && !hasAnswers;
  if (hasAnswers) {
    // A research offers its report instead.
    if (!isResearch) offerFile('file-text', `roomtalk-${room.id}.md`, roomToMarkdown(room));
    offerFile('file-data', `roomtalk-${room.id}.json`, JSON.stringify(room, null, 2));
  }
}

export function askDelete(id: string): void {
  const dialog = byId<HTMLDialogElement>('delete-dialog');
  dialog.dataset.room = id;
  dialog.showModal();
}

/** Shows three lines of a long question, or all of it. */
export function foldQuestion(fold: boolean): void {
  const more = byId('question-more');
  byId('question-text').classList.toggle('folded', fold);
  more.setAttribute('aria-expanded', String(!fold));
  more.textContent = t(fold ? 'seeMore' : 'seeLess');
}

export function setUpRoom(openId: () => string | null, close: () => void, refresh: () => Promise<void>): void {
  setUpResearch(openId, refresh, () => (shown?.id === openId() ? shown : null));
  byId('look').addEventListener('click', () => {
    const id = openId();
    if (id) void chrome.runtime.sendMessage({ order: 'look', id, turn: Number(byId('look').dataset.turn) } satisfies RoomOrder);
  });
  const send = (order: 'stop' | 'continue' | 'archive' | 'restore'): void => {
    const id = openId();
    if (id) void chrome.runtime.sendMessage({ order, id } satisfies RoomOrder);
  };
  for (const order of ['stop', 'continue', 'archive', 'restore'] as const) byId(order).addEventListener('click', () => send(order));

  const dialog = byId<HTMLDialogElement>('delete-dialog');
  byId('delete').addEventListener('click', () => {
    const id = openId();
    if (id) askDelete(id);
  });
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'delete') {
      const id = dialog.dataset.room!;
      void chrome.runtime.sendMessage({ order: 'delete', id } satisfies RoomOrder);
      if (id === openId()) close();
    }
    dialog.returnValue = '';
  });
  byId('fold-all').addEventListener('click', () => {
    const cards = [...document.querySelectorAll<HTMLElement>('#steps .answer:has(.fold)')];
    const isFolded = !cards.every((card) => card.matches('.folded'));
    for (const card of cards) fold(card, isFolded);
  });
  chrome.runtime.onMessage.addListener((message: ChatEvent | RoomOrder) => {
    if ('event' in message) showGrowing(message);
  });
  const question = byId('question-text');
  const isFolded = (): boolean => question.classList.contains('folded');
  foldQuestion(true);
  byId('question-more').addEventListener('click', () => foldQuestion(!isFolded()));
  // The link is there only when something is hidden, which depends on the text and on the width of the page.
  const showLink = (): void => {
    if (isFolded()) byId('question-more').hidden = question.scrollHeight <= question.clientHeight;
  };
  new ResizeObserver(showLink).observe(question);
  new MutationObserver(showLink).observe(question, { childList: true });
  byId('open-tab').addEventListener('click', () => {
    if (tabToOpen !== undefined) void chrome.tabs.update(tabToOpen, { active: true });
  });
  // A menu closes after its use, and when the user goes on with something else.
  document.addEventListener('click', ({ target }) => {
    const menu = byId<HTMLDetailsElement>('more');
    if (!menu.querySelector('summary')!.contains(target as Node)) menu.open = false;
  });
}
