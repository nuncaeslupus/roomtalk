import { summarize } from '../core/summary.ts';
import { heldChatbots } from '../core/held.ts';
import type { Room } from '../core/room.ts';
import { loadRooms, loadWarned } from '../core/store.ts';
import { nameOf } from '../core/export.ts';
import { titleOf } from '../core/title.ts';
import { t } from '../shared/i18n.ts';
import type { ChatbotId } from '../shared/chatbots.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { byId, element, offerFile, redraw } from './dom.ts';
import { setUpForm } from './form-view.ts';
import { drawRoom, setUpRoom } from './room-view.ts';
import { shortStatus, toolName } from './status.ts';

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Every word has to be there, in any order, with or without accents. */
export function matches(room: Room, search: string): boolean {
  const text = plain(room.question);
  return plain(search).split(/\s+/).every((word) => text.includes(word));
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayOf = (date: Date): number => new Date(date).setHours(0, 0, 0, 0);

/** Those that need the user first, then those at work, then the finished ones, newest first. */
export function groupRooms(rooms: Room[], now: Date): { name: string; rooms: Room[] }[] {
  const day = new Intl.RelativeTimeFormat(chrome.i18n.getUILanguage(), { numeric: 'auto' });
  const groupOf = (room: Room): number => {
    if (room.status === 'paused') return 0;
    if (room.status === 'running' || room.status === 'waiting') return 1;
    // Rounded, because a day can have 23 or 25 hours.
    return 2 + Math.min(2, Math.max(0, Math.round((dayOf(now) - dayOf(new Date(room.createdAt))) / DAY_MS)));
  };
  const names = [t('groupPaused'), t('groupActive'), day.format(0, 'day'), day.format(-1, 'day'), t('groupOlder')];
  const newest = rooms.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  return names
    .map((name, index) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), rooms: newest.filter((room) => groupOf(room) === index) }))
    .filter((group) => group.rooms.length > 0);
}

/** What is open is in the address, so going back and reloading work as in any page. */
const openId = (): string | null => /^#room-(\w+)$/.exec(location.hash)?.[1] ?? null;
const open = (id: string): void => void (location.hash = `room-${id}`);
const close = (): void => void (location.hash = '');

function drawRow(room: Room, held: Set<ChatbotId>): HTMLElement {
  const state = room.status === 'waiting' || room.status === 'stopped' ? [shortStatus(room, held)] : [];
  const link = element('a', room.status, element('span', '', titleOf(room.question)), element('small', '', [toolName(room), ...state].join(' · ')));
  link.href = `#room-${room.id}`;
  link.title = titleOf(room.question);
  if (room.id === openId()) link.setAttribute('aria-current', 'page');
  return link;
}

function drawWarnings(warned: Awaited<ReturnType<typeof loadWarned>>): void {
  redraw(byId('warnings'), warned, () =>
    warned.map((chatbot) => {
      const button = element('button', 'dark', t('allowAgain', nameOf(chatbot)));
      button.addEventListener('click', () => void chrome.runtime.sendMessage({ order: 'allow', chatbot } satisfies RoomOrder));
      return element('div', 'card yellow', element('p', '', t('siteWarned', nameOf(chatbot))), button);
    }),
  );
}

async function refresh(): Promise<void> {
  const rooms = await loadRooms();
  const current = rooms.find((room) => room.id === openId());
  const inSettings = location.hash === '#settings';
  byId('current').hidden = !current;
  byId('settings').hidden = !inSettings;
  byId('new-room').hidden = Boolean(current) || inSettings;
  byId('show-settings').toggleAttribute('aria-current', inSettings);
  const warned = await loadWarned();
  const held = heldChatbots(rooms, warned);

  drawWarnings(warned);
  const search = byId<HTMLInputElement>('search').value;
  const archived = byId<HTMLInputElement>('show-archived').checked;
  const groups = groupRooms(rooms.filter((room) => room.archived === archived && matches(room, search)), new Date());
  const content = groups.map((group) => [group.name, group.rooms.map((room) => [room.id, room.status, shortStatus(room, held)])]);
  redraw(byId('room-list'), [openId(), content], () =>
    groups.map((group) => element('section', '', element('h2', '', group.name), ...group.rooms.map((room) => drawRow(room, held)))),
  );
  byId('no-rooms').hidden = rooms.length === 0 || groups.length > 0;
  byId('search').hidden = rooms.length === 0;
  byId('archived-tool').hidden = !archived && !rooms.some((room) => room.archived);
  offerFile('file-summary', 'roomtalk-summary.json', JSON.stringify(summarize(rooms), null, 2));
  if (current) await drawRoom(current, held);
}

export function setUpRooms(): void {
  const askAgain = (): void => {
    if (!location.hash) document.querySelector<HTMLElement>('#new-room textarea')!.focus();
  };
  setUpForm(open);
  setUpRoom(openId, close);
  addEventListener('hashchange', () => {
    byId<HTMLDetailsElement>('whole-question').open = false;
    void refresh().then(askAgain);
  });
  byId('new').addEventListener('click', askAgain);
  byId('search').addEventListener('input', () => void refresh());
  byId('show-archived').addEventListener('change', () => void refresh());
  chrome.storage.onChanged.addListener(() => void refresh());
  void refresh().then(askAgain);
}
