import { summarize } from '../core/summary.ts';
import { heldChatbots } from '../core/held.ts';
import { isActive, type Room, type ToolId } from '../core/room.ts';
import { DAY_MAX, GAP_MS } from '#pace';
import { skipsLimits, usedToday } from '../core/pace.ts';
import { loadRooms, loadWarned } from '../core/store.ts';
import { nameOf } from '../core/export.ts';
import { roomTitle } from '../core/title.ts';
import { t } from '../shared/i18n.ts';
import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { byId, element, offerFile, redraw, toolIcon, typing } from './dom.ts';
import { setUpForm } from './form-view.ts';
import { askDelete, drawRoom, foldQuestion, setUpRoom } from './room-view.ts';
import { shortStatus, toolName, toolText } from './status.ts';
import { setUpSide } from './side.ts';
import { readAhead } from './texts.ts';

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Every word has to be there, in any order, with or without accents. */
export function matches(room: Room, search: string): boolean {
  const text = plain(`${room.title ?? ''} ${room.question}`);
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
  const state = [...(room.archived ? [t('roomArchived')] : []), shortStatus(room, held)].join(' · ');
  const about = element('small', '', state);
  if (room.status === 'running') about.append(typing());
  const kindName = `${toolName(room)}: `;
  const link = element('a', `${room.status} ${room.tool}`, toolIcon(room.tool), element('span', '', element('span', 'unseen', kindName), roomTitle(room)), about);
  link.href = `#room-${room.id}`;
  link.title = kindName + roomTitle(room);
  if (room.id === openId()) link.setAttribute('aria-current', 'page');
  const more = element('button', 'row-more', element('span', 'dots'));
  more.title = t('roomMore');
  more.setAttribute('aria-label', `${t('roomMore')}: ${roomTitle(room)}`);
  const menu = byId('row-menu');
  more.popoverTargetElement = menu;
  // This runs before the menu opens.
  more.addEventListener('click', () => {
    menu.dataset.room = room.id;
    byId('row-archive').hidden = isActive(room) || room.archived;
    byId('row-restore').hidden = !room.archived;
    const { left, top, bottom } = more.getBoundingClientRect();
    const isLow = bottom > innerHeight - 150;
    Object.assign(menu.style, { left: `${left}px`, top: isLow ? 'auto' : `${bottom + 4}px`, bottom: isLow ? `${innerHeight - top + 4}px` : 'auto' });
  });
  return element('div', room.archived ? 'row archived' : 'row', link, more);
}

const KINDS = ['compare', 'conversation', 'research'] as const;
/** The kinds of room that the list shows. */
const kinds = new Set<ToolId>(KINDS);
let showsArchived = false;

function drawKinds(): void {
  redraw(byId('kinds'), [...kinds], () => KINDS.map((tool) => {
    const button = element('button', tool, toolIcon(tool), toolText(tool));
    button.setAttribute('aria-pressed', String(kinds.has(tool)));
    button.addEventListener('click', () => {
      if (!kinds.delete(tool)) kinds.add(tool);
      void refresh();
    });
    return button;
  }));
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
  const groups = groupRooms(rooms.filter((room) => (showsArchived || !room.archived) && kinds.has(room.tool) && matches(room, search)), new Date());
  const content = groups.map((group) => [group.name, group.rooms.map((room) => [room.id, room.title, room.status, room.archived, shortStatus(room, held)])]);
  redraw(byId('room-list'), [openId(), content], () =>
    groups.map((group) => element('section', '', element('h2', '', group.name), ...group.rooms.map((room) => drawRow(room, held)))),
  );
  drawKinds();
  byId('kinds').hidden = new Set(rooms.map(({ tool }) => tool)).size < 2;
  byId('no-rooms').hidden = rooms.length === 0 || groups.length > 0;
  byId('search').hidden = rooms.length === 0;
  byId('show-archived').hidden = !showsArchived && !rooms.some((room) => room.archived);
  byId('show-archived').setAttribute('aria-pressed', String(showsArchived));
  byId('show-archived').title = t('listArchived');
  offerFile('file-summary', 'roomtalk-summary.json', JSON.stringify(summarize(rooms), null, 2));
  const skips = await skipsLimits();
  byId<HTMLInputElement>('skip-limits').checked = skips;
  byId('notice-limits').textContent = skips ? t('noticeSkipped') : t('noticeLimits', String(GAP_MS / 1000), String(DAY_MAX));
  const used = await usedToday();
  byId('used-today').textContent = t('carefulUsed', CHATBOTS.map(({ id, name }) => `${name} ${used[id] ?? 0}`).join(' · '));
  if (current) await drawRoom(current, held);
}

function setUpRowMenu(): void {
  const menu = byId('row-menu');
  const act = (id: string, work: (room: string) => void): void =>
    byId(id).addEventListener('click', () => {
      menu.hidePopover();
      work(menu.dataset.room!);
    });
  for (const order of ['archive', 'restore'] as const) {
    act(`row-${order}`, (id) => void chrome.runtime.sendMessage({ order, id } satisfies RoomOrder));
  }
  act('row-delete', askDelete);
}

export function setUpRooms(): void {
  byId('skip-limits').addEventListener('change', (event) => {
    void chrome.runtime.sendMessage({ order: 'skip-limits', on: (event.target as HTMLInputElement).checked } satisfies RoomOrder);
  });
  byId('careful-gap').textContent = t('carefulGap', String(GAP_MS / 1000));
  byId('careful-day').textContent = t('carefulDay', String(DAY_MAX));
  const askAgain = (): void => {
    if (!location.hash) document.querySelector<HTMLElement>('#new-room textarea')!.focus();
  };
  setUpForm(open);
  setUpRoom(openId, close, refresh);
  setUpRowMenu();
  setUpSide();
  addEventListener('hashchange', () => {
    foldQuestion(true);
    document.querySelector('main')!.scrollTo({ top: 0, behavior: 'instant' });
    void refresh().then(askAgain);
  });
  byId('new').addEventListener('click', askAgain);
  byId('search').addEventListener('input', () => void refresh());
  byId('show-archived').addEventListener('click', () => {
    showsArchived = !showsArchived;
    void refresh();
  });
  chrome.storage.onChanged.addListener(() => void refresh());
  void refresh().then(askAgain);
  void loadRooms().then(readAhead);
}
