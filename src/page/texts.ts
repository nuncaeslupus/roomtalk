/** The texts of rooms that live in the storage. Those already read stay in the memory of the browser until it closes. */
import type { Room } from '../core/room.ts';
import { wholeRoom } from '../core/saver.ts';

const PREFIX = 'text:';
/** How many of the newest rooms are read before the user asks for them. */
const AHEAD = 10;
const read = new Map<string, Room>();
const reading = new Map<string, Promise<Room>>();

export const readyRoom = (id: string): Room | undefined => read.get(id);

async function fetchRoom(entry: Room): Promise<Room> {
  const key = PREFIX + entry.id;
  const kept = (await chrome.storage.session.get(key))[key] as Room | undefined;
  const room = kept ?? (await wholeRoom(entry));
  read.set(entry.id, room);
  // That memory has a limit: without room in it, this page still remembers.
  if (!kept) await chrome.storage.session.set({ [key]: room }).catch(() => {});
  return room;
}

export function readRoom(entry: Room): Promise<Room> {
  const ready = read.get(entry.id);
  if (ready) return Promise.resolve(ready);
  const now = reading.get(entry.id) ?? fetchRoom(entry).finally(() => reading.delete(entry.id));
  reading.set(entry.id, now);
  return now;
}

/** One after another, so that the room that the user opens does not wait for them. */
export async function readAhead(rooms: Room[]): Promise<void> {
  const newest = rooms.filter((room) => room.textAway && !room.archived).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const room of newest.slice(0, AHEAD)) {
    // Without access the others would fail too.
    if (!(await readRoom(room).then(() => true, () => false))) return;
  }
}
