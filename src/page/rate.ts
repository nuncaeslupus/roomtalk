/** Under a finished room, a line that asks for a rating in the store. Once it is used or closed it never comes back; the link in the settings stays. */
import type { Room } from '../core/room.ts';
import { loadRooms } from '../core/store.ts';
import { t } from '../shared/i18n.ts';
import { byId } from './dom.ts';

const KEY = 'ratingAsked';
/** Rooms that ended well before the first ask, so that it never greets somebody new. */
const ROOMS = 3;
const CHROME = 'https://chromewebstore.google.com/detail/ahmhfleehdofmhcfgpbglkonoikmmojn/reviews';
/** By the ID that each store gives to the extension. */
const STORES: Record<string, string> = {
  baghhdigfeblahppnaclcenhmafehghf: 'https://microsoftedge.microsoft.com/addons/detail/baghhdigfeblahppnaclcenhmafehghf',
  'roomtalk@nuncaeslupus.github.io': 'https://addons.mozilla.org/addon/roomtalk@nuncaeslupus.github.io',
};

/** A copy that came from no store goes to Chrome's. */
export const ratingAddress = (extension: string): string => STORES[extension] ?? CHROME;

const wentWell = (room: Room): boolean => room.status === 'done';

/** Never while the room works, waits or was stopped. */
export const canAskRating = (room: Room, rooms: Room[]): boolean =>
  wentWell(room) && !room.archived && rooms.filter(wentWell).length >= ROOMS;

export const asksRating = async (room: Room): Promise<boolean> =>
  (await chrome.storage.local.get(KEY))[KEY] !== true && canAskRating(room, await loadRooms());

export function setUpRating(): void {
  // The page draws itself again when the storage changes, and the line goes away.
  const done = (): void => void chrome.storage.local.set({ [KEY]: true });
  for (const id of ['rate-link', 'rate-always']) {
    const link = byId<HTMLAnchorElement>(id);
    link.href = ratingAddress(chrome.runtime.id);
    link.addEventListener('click', done);
  }
  byId('rate-close').title = t('rateClose');
  byId('rate-close').addEventListener('click', done);
}
