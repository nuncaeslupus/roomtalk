import { authorsOf, letterOf, nameOf, orderedSteps, roomToMarkdown } from '../core/export.ts';
import { isActive, type Room, type Step } from '../core/room.ts';
import { isSafe, storageState, wholeRoom } from '../core/saver.ts';
import { isWhole, titleOf } from '../core/title.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { bubble, byId, element, offerFile, redraw } from './dom.ts';
import { drawMarkdown } from './markdown.ts';
import { explainPause, problemStep, shortStatus, toolName } from './status.ts';

function drawStep(room: Room, step: Step): HTMLElement {
  const title = element('h2', '', bubble(step.chatbot), step.authors ? t(room.tool === 'compare' ? 'evaluatorTitle' : 'conclusionTitle', nameOf(step.chatbot)) : nameOf(step.chatbot));
  if (room.tool === 'conversation' && !step.authors) title.append(element('span', 'hint', t('roomRound', String(step.round))));
  // The judge speaks of answers A and B: say here which one this is.
  const letter = letterOf(room, step);
  if (letter) title.append(element('span', 'hint', t('answerLetter', letter)));
  if (step.chatId && step.answer !== null) {
    const link = element('a', '', t('openChat'));
    link.href = CHATBOTS.find((item) => item.id === step.chatbot)!.chatUrl(step.chatId);
    link.target = '_blank';
    title.append(link);
  }
  const card = element('article', step.authors ? 'card answer yellow' : 'card answer', title);
  if (step.authors) card.append(element('p', 'hint', authorsOf(step)));
  const waiting = room.status === 'running' ? t('stepWaiting') : t('stepNoAnswer');
  card.append(step.answer === null ? element('p', 'hint', waiting) : drawMarkdown(step.answer));
  return card;
}

/** Rooms read from the storage, while this page is open. */
const fetched = new Map<string, Room>();

async function saveText(room: Room): Promise<MessageKey | null> {
  if (room.steps.length === 0) return null;
  if (await isSafe(room.id)) return 'savedInDrive';
  return (await storageState()).connected ? 'savingInDrive' : 'savedNowhere';
}

/** The tab where the user can solve the pause. */
let tabToOpen: number | undefined;

/** Only the last drawing counts: another may have started while this one was reading. */
let drawing = 0;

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
    byId('room-status').textContent = t('roomFetching');
    const whole = fetched.get(entry.id) ?? (await wholeRoom(entry).catch(() => null));
    if (whole) fetched.set(entry.id, whole);
    failed = !whole;
    room = whole ? { ...whole, archived: entry.archived } : { ...entry, steps: [] };
  }
  const saved = await saveText(entry);
  if (mine !== drawing) return;
  byId('room-saved').hidden = !saved;
  if (saved) byId('room-saved').textContent = t(saved);
  byId('room-question').textContent = titleOf(room.question);
  byId('whole-question').hidden = isWhole(room.question);
  if (byId('question-text').textContent !== room.question) byId('question-text').textContent = room.question;
  byId('room-status').textContent = failed ? t('roomNotFetched') : `${toolName(room)} · ${shortStatus(room, held)}`;
  byId('room-hint').hidden = room.status !== 'running';
  const steps = byId('steps');
  steps.className = room.tool;
  redraw(steps, [room.id, room.status, room.steps.map((step) => [step.turn, step.answer, step.chatId])], () => orderedSteps(room).map((step) => drawStep(room, step)));
  showFinalWord(room);

  byId('pause').hidden = room.status !== 'paused';
  byId('pause-text').textContent = explainPause(room);
  const step = problemStep(room);
  byId('open-tab').hidden = !step || room.tabs[step.chat] === undefined || room.pauseReason === 'closed';
  if (step) byId('open-tab').textContent = t('openTab', nameOf(step.chatbot));
  tabToOpen = step && room.tabs[step.chat];

  byId('stop').hidden = !isActive(room);
  byId('archive').hidden = isActive(room) || room.archived;
  byId('restore').hidden = !room.archived;
  const hasAnswers = room.steps.some((step) => step.answer !== null);
  byId('file-text').hidden = byId('file-data').hidden = !hasAnswers;
  byId('more').hidden = isActive(room) && !hasAnswers;
  if (hasAnswers) {
    offerFile('file-text', `roomtalk-${room.id}.md`, roomToMarkdown(room));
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

export function setUpRoom(openId: () => string | null, close: () => void): void {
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
