import { authorsOf, nameOf, roomToMarkdown } from '../core/export.ts';
import { isActive, type Room, type Step } from '../core/room.ts';
import { isSafe, storageState, wholeRoom } from '../core/saver.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import type { ChatbotId } from '../shared/chatbots.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { byId, element, offerFile } from './dom.ts';
import { drawMarkdown } from './markdown.ts';
import { explain } from './status.ts';

function drawStep(room: Room, step: Step): HTMLElement {
  const title = step.authors ? t('evaluatorTitle', nameOf(step.chatbot)) : nameOf(step.chatbot);
  const card = element('article', step.authors ? 'answer wide' : 'answer', element('h3', '', title));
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

/** Only the last drawing counts: another may have started while this one was reading. */
let drawing = 0;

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
  byId('room-question').textContent = room.question;
  byId('room-status').textContent = failed ? t('roomNotFetched') : explain(room, held);
  byId('room-hint').hidden = room.status !== 'running';
  const steps = byId('steps');
  steps.className = room.tool;
  steps.replaceChildren(...room.steps.map((step) => drawStep(room, step)));

  byId('continue').hidden = room.status !== 'paused';
  byId('stop').hidden = !isActive(room);
  byId('archive').hidden = isActive(room) || room.archived;
  byId('restore').hidden = !room.archived;
  const hasAnswers = room.steps.some((step) => step.answer !== null);
  byId('files').hidden = !hasAnswers;
  if (hasAnswers) {
    offerFile('file-text', `roomtalk-${room.id}.md`, roomToMarkdown(room));
    offerFile('file-data', `roomtalk-${room.id}.json`, JSON.stringify(room, null, 2));
  }
}

export function setUpRoom(openId: () => string | null, close: () => void): void {
  const send = (order: 'stop' | 'continue' | 'archive' | 'restore' | 'delete'): void => {
    const id = openId();
    if (id) void chrome.runtime.sendMessage({ order, id } satisfies RoomOrder);
  };
  for (const order of ['stop', 'continue', 'archive', 'restore'] as const) byId(order).addEventListener('click', () => send(order));

  const dialog = byId<HTMLDialogElement>('delete-dialog');
  byId('delete').addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'delete') {
      send('delete');
      close();
    }
    dialog.returnValue = '';
  });
  byId('back').addEventListener('click', close);
}
