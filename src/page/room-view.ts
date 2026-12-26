import { authorsOf, nameOf, roomToMarkdown } from '../core/export.ts';
import { isActive, type Room, type Step } from '../core/room.ts';
import { t } from '../shared/i18n.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { byId, element, offerFile } from './dom.ts';
import { explain } from './status.ts';

function drawStep(room: Room, step: Step): HTMLElement {
  const title = step.authors ? t('evaluatorTitle', nameOf(step.chatbot)) : nameOf(step.chatbot);
  const card = element('article', step.authors ? 'answer wide' : 'answer', element('h3', '', title));
  if (step.authors) card.append(element('p', 'hint', authorsOf(step)));
  const waiting = room.status === 'running' ? t('stepWaiting') : t('stepNoAnswer');
  card.append(step.answer === null ? element('p', 'hint', waiting) : element('div', 'text', step.answer));
  return card;
}

export function drawRoom(room: Room): void {
  byId('room-question').textContent = room.question;
  byId('room-status').textContent = explain(room);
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
