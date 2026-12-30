import { summarize } from '../core/summary.ts';
import { heldChatbots } from '../core/held.ts';
import { isActive, type Room } from '../core/room.ts';
import { loadRooms, loadWarned } from '../core/store.ts';
import { nameOf } from '../core/export.ts';
import { t } from '../shared/i18n.ts';
import type { ChatbotId } from '../shared/chatbots.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { byId, element, offerFile } from './dom.ts';
import { setUpForm } from './form-view.ts';
import { drawRoom, setUpRoom } from './room-view.ts';
import { shortStatus } from './status.ts';

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Every word has to be there, in any order, with or without accents. */
export function matches(room: Room, search: string): boolean {
  const text = plain(room.question);
  return plain(search).split(/\s+/).every((word) => text.includes(word));
}

/** The room that is open is in the address, so going back and reloading work as in any page. */
const openId = (): string | null => /^#room-(\w+)$/.exec(location.hash)?.[1] ?? null;
const open = (id: string): void => void (location.hash = `room-${id}`);
const close = (): void => void (location.hash = '');

function drawRow(room: Room, held: Set<ChatbotId>): HTMLElement {
  const link = element('a', '', room.question);
  link.href = `#room-${room.id}`;
  const date = new Date(room.createdAt).toLocaleString(chrome.i18n.getUILanguage(), { dateStyle: 'medium', timeStyle: 'short' });
  const tool = t(room.tool === 'compare' ? 'toolCompare' : 'toolConversation');
  return element('li', room.status, link, element('span', 'hint', [shortStatus(room, held), tool, date].join(' · ')));
}

function drawWarnings(warned: Awaited<ReturnType<typeof loadWarned>>): void {
  byId('warnings').replaceChildren(
    ...warned.map((chatbot) => {
      const button = element('button', '', t('allowAgain', nameOf(chatbot)));
      button.addEventListener('click', () => void chrome.runtime.sendMessage({ order: 'allow', chatbot } satisfies RoomOrder));
      return element('div', 'notice', element('p', '', t('siteWarned', nameOf(chatbot))), button);
    }),
  );
}

async function refresh(): Promise<void> {
  const rooms = await loadRooms();
  const current = rooms.find((room) => room.id === openId());
  byId('all-rooms').hidden = Boolean(current);
  byId('current').hidden = !current;
  const warned = await loadWarned();
  const held = heldChatbots(rooms, warned);
  if (current) await drawRoom(current, held);

  drawWarnings(warned);
  const search = byId<HTMLInputElement>('search').value;
  const archived = byId<HTMLInputElement>('show-archived').checked;
  const shown = rooms
    .filter((room) => room.archived === archived && matches(room, search))
    .sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || b.createdAt.localeCompare(a.createdAt));
  byId('room-list').replaceChildren(...shown.map((room) => drawRow(room, held)));
  byId('no-rooms').hidden = shown.length > 0;
  byId('list-tools').hidden = rooms.length === 0;
  offerFile('file-summary', 'roomtalk-summary.json', JSON.stringify(summarize(rooms), null, 2));
}

export function setUpRooms(): void {
  setUpForm(open);
  setUpRoom(openId, close);
  addEventListener('hashchange', () => void refresh());
  byId('search').addEventListener('input', () => void refresh());
  byId('show-archived').addEventListener('change', () => void refresh());
  chrome.storage.onChanged.addListener(() => void refresh());
  void refresh();
}
