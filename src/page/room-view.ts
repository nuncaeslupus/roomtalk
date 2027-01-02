import { letterOf, nameOf, orderedSteps } from '../core/export.ts';
import { isActive, type PauseReason, type Room, type Step } from '../core/room.ts';
import { isSafe, storageState } from '../core/saver.ts';
import { isWhole, roomTitle } from '../core/title.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { ChatEvent, RoomOrder } from '../shared/messages.ts';
import { authorList, letterBubble, nameAnswers, setUpTips } from './answer-name.ts';
import { drawDownload, setUpDownload } from './download.ts';
import { awayIcon, bubble, byId, element, redraw, toolIcon } from './dom.ts';
import { foldAll, makeFoldable, showFoldAll, stateLine } from './fold.ts';
import { readable } from '../core/research/sections.ts';
import { drawMarkdown } from './markdown.ts';
import { progressAddress } from '../core/saver.ts';
import { drawLive, hearLive, STATE_TEXT } from './progress-view.ts';
import { drawExtra, drawResearch, drawTalk, setUpResearch, stepTitle } from './research-view.ts';
import { setUpShare } from './share-view.ts';
import { asksRating, setUpRating } from './rate.ts';
import { readRoom, readyRoom } from './texts.ts';
import { explainPause, freeText, isForUser, limitText, problemStep, shortStatus, toolName } from './status.ts';

const keyOf = (room: string, turn: number): string => `${room}-${turn}`;

/** Answers that are being written now, as far as they go. */
const growing = new Map<string, string>();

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
  const place = card?.querySelector('.so-far');
  if (!place) return;
  const text = drawMarkdown(shown?.tool === 'research' ? readable(event.text) : event.text);
  const authors = shown?.steps.find((step) => step.turn === event.turn)?.authors;
  place.replaceChildren(authors ? nameAnswers(text, authors) : text);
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

function stateOf(room: Room, step: Step): HTMLElement {
  if (step.code === 'blocked') return stateLine('held', t('stepBlocked'));
  if (step.answer !== null) return stateLine('done', t(STATE_TEXT.done));
  const limited = room.status !== 'paused' && room.status !== 'stopped' && limitText(step);
  if (limited) return stateLine('held', limited);
  if (room.status !== 'running' || step.problem) return stateLine('held', t(room.status === 'stopped' ? 'roomStopped' : STATE_TEXT.held));
  return step.queued ? stateLine('left', t('stepQueued')) : stateLine('active', t('stepWaiting'));
}

function drawStep(room: Room, step: Step): HTMLElement {
  // Its words can take two lines, and the buttons always stay in the card.
  const words = element('span', 'words', room.tool === 'research' ? stepTitle(step) : step.authors ? t(room.tool === 'compare' ? 'evaluatorTitle' : 'conclusionTitle', nameOf(step.chatbot)) : nameOf(step.chatbot));
  const title = element('h2', '', bubble(step.chatbot), words);
  if (room.tool === 'conversation' && !step.authors) words.append(element('span', 'hint', t('roomRound', String(step.round))));
  // The judge speaks of answers A and B: say here which one this is.
  const letter = letterOf(room, step);
  if (letter) words.append(element('span', 'hint', `${t('answerWord')}\u00a0`, letterBubble(letter, step.chatbot)));
  let link: HTMLAnchorElement | null = null;
  if (step.chatId && step.answer !== null) {
    link = element('a', '', awayIcon());
    link.title = t('openChat');
    link.setAttribute('aria-label', t('openChat'));
    link.href = CHATBOTS.find((item) => item.id === step.chatbot)!.chatUrl(step.chatId);
    link.target = '_blank';
  }
  const key = keyOf(room.id, step.turn);
  const card = element('article', step.authors ? 'card answer yellow' : 'card answer', title);
  if (step.mode !== undefined && step.phase !== 'planned') words.append(element('span', 'hint mode', step.mode ?? t('modeUnknown')));
  words.append(stateOf(room, step));
  if (link) title.append(link);
  const draw = (text: string): HTMLElement => {
    const drawn = drawMarkdown(room.tool === 'research' ? readable(text) : text);
    return step.authors ? nameAnswers(drawn, step.authors) : drawn;
  };
  const authors = step.authors ? [authorList(step.authors)] : [];
  if (step.answer === null) {
    const text = room.status === 'running' ? growing.get(key) : undefined;
    card.append(...authors, element('div', 'so-far', text ? draw(text) : element('p', 'hint', t(room.status === 'running' ? 'stepWillShow' : 'stepNoAnswer'))), ...(room.tool === 'research' ? [tabButtons(room, step)] : []));
    makeFoldable(card, title, key, false);
    return card;
  }
  growing.delete(key);
  const text = draw(step.answer);
  // Folded, a card says how its answer starts.
  card.append(element('p', 'preview hint', text.textContent.trim().slice(0, 200)), ...authors, text);
  // A research has many long answers.
  makeFoldable(card, title, key, room.tool === 'research');
  return card;
}

/** What the sites said instead of an answer, to copy it. */
function drawNotices(room: Room): void {
  const notices = room.notices ?? [];
  byId('notices').hidden = !notices.length;
  redraw(byId('notices-list'), [room.id, notices], () => notices.map(({ chatbot, text }) => {
    const copy = element('button', 'quiet', t('shareCopy'));
    copy.addEventListener('click', () => void navigator.clipboard.writeText(`${nameOf(chatbot)}: ${text}`).then(() => (copy.textContent = t('shareCopied'))));
    return element('li', '', element('strong', '', nameOf(chatbot)), element('p', '', text), copy);
  }));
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
  for (const id of ['room-saved', 'room-hint', 'pause', 'stop', 'talk', 'contents', 'topics', 'topics-about', 'now', 'report-about', 'notices', 'file', 'share']) byId(id).hidden = true;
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
  if (!isResearch) for (const id of ['talk', 'contents', 'topics', 'topics-about', 'now', 'report-about', 'proposal']) byId(id).hidden = true;
  steps.hidden = false;
  if (isResearch) {
    drawResearch(room, (step) => drawStep(room, step));
    // The words of the user are kept with the room, also when its text is in the storage.
    drawTalk({ ...room, textAway: false }, growingOf);
  } else redraw(steps, [room.id, room.status, room.steps.map((step) => [step.turn, step.answer, step.chatId, step.mode])], () => orderedSteps(room).map((step) => drawStep(room, step)));
  showFoldAll();
  showFinalWord(room);

  // A research also says here that it is over, or that it waits for the user, with the button to go on.
  const isFree = isResearch && !room.archived && (isForUser(room) || !isActive(room));
  const isStopped = room.status === 'stopped' && !isResearch && !failed && !room.archived;
  byId('pause').hidden = room.status !== 'paused' && !isFree && !isStopped;
  byId('pause').classList.toggle('yellow', room.status === 'paused');
  byId('pause-state').textContent = t(room.status === 'done' ? 'roomDone' : room.status === 'stopped' ? 'roomStopped' : 'roomPaused');
  const asksExtra = drawExtra(isFree && room.status === 'done' ? room : null);
  byId('pause-text').textContent = isFree ? freeText(room, asksExtra) : isStopped ? t('stoppedAbout') : explainPause(room);
  byId('talk-go').hidden = !isFree;
  byId('talk-go').textContent = t(room.pauseReason === 'questions' && room.status === 'paused' ? 'researchBegin' : asksExtra ? 'extraGo' : 'researchGoOn');
  byId('proposed-none').hidden = !asksExtra;
  byId('more-topics').hidden = !isFree || room.status !== 'done' || asksExtra;
  byId('see-limits').hidden = room.pauseReason !== 'day-limit';
  byId('continue').hidden = isFree || room.pauseReason === 'day-limit';
  const step = problemStep(room);
  byId('open-tab').hidden = isFree || !step || room.tabs[step.chat] === undefined || room.pauseReason === 'closed';
  if (step) byId('open-tab').textContent = t('openTab', nameOf(step.chatbot));
  tabToOpen = step && room.tabs[step.chat];
  const canLook = Boolean(step?.chatId && step.answer === null && LOOKS.includes(room.pauseReason!));
  byId('look').hidden = isFree || !canLook;
  byId('look').dataset.turn = String(step?.turn);
  byId('continue').textContent = t(canLook && room.pauseReason === 'no-code' ? 'useAsIs' : 'roomContinue');
  drawNotices(room);
  const isRateable = !failed && (await asksRating(room));
  const follow = isResearch ? await progressAddress(room.id) : null;
  if (mine !== drawing) return;
  byId('rate').hidden = !isRateable;
  byId('follow').hidden = !follow;
  if (follow) byId<HTMLAnchorElement>('follow-link').href = follow;

  byId('stop').hidden = !isActive(room);
  byId('archive').hidden = isActive(room) || room.archived;
  byId('restore').hidden = !room.archived;
  const hasAnswers = room.steps.some((step) => step.answer !== null);
  drawDownload(room, hasAnswers);
  byId('share').hidden = !hasAnswers;
  byId('more').hidden = isActive(room) && !hasAnswers;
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
  setUpShare(() => (shown?.id === openId() ? shown : null));
  setUpRating();
  setUpDownload(() => (shown?.id === openId() ? shown : null));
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
  byId('fold-all').addEventListener('click', foldAll);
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
  setUpTips();
  // A menu closes after its use, and when the user goes on with something else.
  const menus = [byId<HTMLDetailsElement>('file'), byId<HTMLDetailsElement>('more')];
  document.addEventListener('click', ({ target }) => {
    for (const menu of menus) if (!menu.querySelector('summary')!.contains(target as Node)) menu.open = false;
  });
  document.addEventListener('keydown', ({ key }) => {
    const menu = menus.find(({ open }) => open);
    if (key !== 'Escape' || !menu) return;
    menu.open = false;
    menu.querySelector('summary')!.focus();
  });
}
