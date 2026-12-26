import { PLUGINS } from '#plugins';
import { summarize, type Batch } from '../core/batch.ts';
import type { RoomLanguage } from '../core/code.ts';
import { nameOf, roomToMarkdown } from '../core/export.ts';
import type { PauseReason, Room } from '../core/room.ts';
import type { ChatbotId } from '../shared/chatbots.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { byId, offerFile } from './dom.ts';

const PAUSE_TEXT: Record<Exclude<PauseReason, 'user'>, MessageKey> = {
  login: 'pauseLogin',
  limit: 'pauseLimit',
  'human-check': 'pauseHuman',
  warning: 'pauseWarning',
  unknown: 'pauseUnknown',
  timeout: 'pauseTimeout',
  'no-code': 'pauseNoCode',
  blocked: 'pauseBlocked',
  closed: 'pauseClosed',
};

const send = (order: RoomOrder): Promise<unknown> => chrome.runtime.sendMessage(order);

function startRoom(form: HTMLFormElement): void {
  const data = new FormData(form);
  const first = data.get('first') as ChatbotId;
  const others = PLUGINS.map((plugin) => plugin.id).filter((id) => id !== first);
  const { availLeft, availTop, availWidth, availHeight } = screen as Screen & { availLeft: number; availTop: number };
  void chrome.storage.local.set({ termsAccepted: true });
  void send({
    order: 'start',
    request: {
      question: String(data.get('question')).trim(),
      language: data.get('language') as RoomLanguage,
      chatbots: [first, ...others],
    },
    area: { left: availLeft, top: availTop, width: availWidth, height: availHeight },
    rooms: Number(data.get('rooms')),
  });
}

function statusText(room: Room, chatbot: string): string {
  if (room.status === 'running') return t('roomRunning');
  if (room.status === 'done') return t('roomDone');
  if (room.status === 'stopped' || !room.pauseReason || room.pauseReason === 'user') return t('roomStopped');
  return t(PAUSE_TEXT[room.pauseReason], chatbot);
}

function draw(room: Room | undefined, batch: Batch | undefined): void {
  byId('current').hidden = !room;
  if (!room) return;
  const many = batch !== undefined && batch.total > 1;
  const paused = room.status === 'paused';
  const active = paused || room.status === 'running';

  byId('new-room').hidden = active;
  byId('room-status').textContent = statusText(room, nameOf(room.steps.at(-1)!.chatbot));
  const number = many ? t('roomNumber', String(Math.min(batch.results.length + 1, batch.total)), String(batch.total)) : '';
  byId('room-hint').textContent = [number, room.status === 'running' ? t('roomVisible') : ''].filter(Boolean).join('. ');
  byId('steps').replaceChildren(
    ...room.steps.map((step) => {
      const line = document.createElement('li');
      line.textContent = t(step.phase === 'answered' ? 'stepAnswered' : 'stepWaiting', nameOf(step.chatbot));
      return line;
    }),
  );
  byId('continue').hidden = !paused || room.pauseReason === 'closed';
  byId('skip').hidden = !paused || !many;
  byId('stop').hidden = !active;

  const hasAnswers = room.steps.some((step) => step.answer !== null);
  byId('file-text').hidden = byId('file-data').hidden = !hasAnswers;
  if (hasAnswers) {
    offerFile('file-text', `roomtalk-${room.id}.md`, roomToMarkdown(room));
    offerFile('file-data', `roomtalk-${room.id}.json`, JSON.stringify(room, null, 2));
  }
  byId('file-summary').hidden = !many;
  if (many) offerFile('file-summary', 'roomtalk-summary.json', JSON.stringify(summarize(batch), null, 2));
}

export function setUpRoom(): void {
  const form = byId<HTMLFormElement>('new-room');
  const field = (name: string): HTMLSelectElement => form.elements.namedItem(name) as HTMLSelectElement;
  for (const { id } of PLUGINS) field('first').add(new Option(nameOf(id), id));
  const names = new Intl.DisplayNames(chrome.i18n.getUILanguage(), { type: 'language' });
  for (const option of field('language').options) option.textContent = names.of(option.value) ?? option.value;
  field('language').value = chrome.i18n.getUILanguage().startsWith('es') ? 'es' : 'en';

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    startRoom(form);
  });
  for (const order of ['stop', 'skip', 'continue'] as const) byId(order).addEventListener('click', () => void send({ order }));

  const refresh = async (): Promise<void> => {
    const { room, batch, termsAccepted } = await chrome.storage.local.get(['room', 'batch', 'termsAccepted']);
    if (termsAccepted) (form.elements.namedItem('terms') as HTMLInputElement).checked = true;
    draw(room as Room | undefined, batch as Batch | undefined);
  };
  chrome.storage.onChanged.addListener(() => void refresh());
  void refresh();
}
