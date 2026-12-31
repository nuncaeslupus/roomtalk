/**
 * Copies the rooms to the storage that the user connected. It works apart from the runner and
 * never stops a room: what fails is tried again later. Its notes have their own entries, so
 * that saving never overwrites what the runner is doing.
 */
import { drive } from '../storage/drive/index.ts';
import { StorageError } from '../storage/types.ts';
import { folderName, RECORD_FILE, roomFiles } from './files.ts';
import { progressFile } from './research/progress-file.ts';
import { isActive, isAnswered, type Room } from './room.ts';
import { loadRoom, loadRooms, roomKey } from './store.ts';

const PREFIX = 'saved:';
/** The place whose rooms are already in the list. */
const BROUGHT_KEY = 'broughtFrom';
const PROBLEM_KEY = 'storageProblem';
export const SAVE_ALARM = 'save';

interface Saved {
  folder: string;
  files: Record<string, string>;
  /** A mark of what each file says there, so that a long research does not send all its files at every step. */
  marks?: Record<string, string>;
  /** Which moment of the room is safe in the storage. */
  moment: string | null;
  /** The document that follows a research, for a phone. */
  progress?: string;
  /** The user deleted the room: its folder goes to the trash. */
  trash: boolean;
}

/**
 * Changes when there is something new worth saving. The chats of the messages without an answer count too:
 * with them, a room that lost this browser finds the answers that finished meanwhile.
 */
const momentOf = (room: Room): string => [
  room.status, room.archived, room.steps.length, room.steps.filter(isAnswered).length,
  ...room.steps.flatMap((step) => (!isAnswered(step) && step.chatId ? [step.chatId] : [])),
].join();

async function loadSaved(id: string): Promise<Saved | null> {
  return ((await chrome.storage.local.get(PREFIX + id))[PREFIX + id] as Saved | undefined) ?? null;
}

const keepSaved = (id: string, saved: Saved): Promise<void> => chrome.storage.local.set({ [PREFIX + id]: saved });

/** The room may have been deleted meanwhile, so the rest of its note is read again. */
async function keepMarks(id: string, marks: Record<string, string>): Promise<void> {
  const saved = await loadSaved(id);
  if (saved) await keepSaved(id, { ...saved, marks });
}

async function markOf(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(digest).slice(0, 12)));
}

async function saveRoomFiles(room: Room): Promise<void> {
  const moment = momentOf(room);
  let saved = await loadSaved(room.id);
  if (saved?.moment === moment || room.steps.length === 0 || (room.textAway && !saved)) return;

  // A room whose text is away changes only when it is archived.
  const files = roomFiles(await wholeRoom(room));
  const missing = Object.keys(files).filter((name) => !saved?.files[name]);
  if (!saved || missing.length) {
    // The IDs are kept before they are used: an interrupted save goes on with the same files.
    const [folder, ...ids] = await drive.newIds(missing.length + 1);
    saved = {
      folder: saved?.folder ?? folder!, moment: null, trash: false, marks: saved?.marks ?? {},
      files: { ...saved?.files, ...Object.fromEntries(missing.map((name, index) => [name, ids[index]!])) },
    };
    await keepSaved(room.id, saved);
  }
  if (saved.moment === null) await drive.save({ id: saved.folder, name: folderName(room) });
  const marks = { ...saved.marks };
  // The record goes first: a room can come back from it alone, and the extension can be removed at any moment.
  const inOrder = Object.entries(files).sort(([a], [b]) => Number(b === RECORD_FILE) - Number(a === RECORD_FILE));
  for (const [name, text] of inOrder) {
    const mark = await markOf(text);
    if (marks[name] === mark) continue;
    await drive.save({ id: saved.files[name]!, name, folder: saved.folder, text });
    marks[name] = mark;
    await keepMarks(room.id, marks);
  }
  if (room.tool === 'research' && !room.textAway) saved.progress = await saveProgress(room, saved);
  // The room may have been deleted meanwhile.
  const { trash } = (await loadSaved(room.id)) ?? saved;
  await keepSaved(room.id, { ...saved, marks, moment, trash });
}

/** It is only a help: a problem with it must not stop the rest. */
async function saveProgress(room: Room, saved: Saved): Promise<string | undefined> {
  const id = await drive.saveDocument({ id: saved.progress ?? null, folder: saved.folder, ...progressFile(room) }).catch(() => null);
  return id || saved.progress;
}

/** The address of the document that follows a research, once it is there. */
export async function progressAddress(id: string): Promise<string | null> {
  const progress = (await loadSaved(id))?.progress;
  return progress ? `https://docs.google.com/document/d/${progress}/view` : null;
}

/** Where the files of a room are, once they are there. */
export async function savedFolder(id: string): Promise<string | null> {
  const saved = await loadSaved(id);
  return saved?.moment ? saved.folder : null;
}

/** What stays in the browser of a room that is safe in the storage. */
function entryOf(room: Room): Room {
  const steps = room.steps.map((step) => ({ ...step, sent: '', answer: step.answer === null ? null : '' }));
  return { ...room, steps, textAway: true };
}

/** Puts in the list the rooms that the storage already had, from another computer or an earlier installation. */
async function bringRooms(): Promise<void> {
  const place = await drive.place();
  const all = await chrome.storage.local.get(null);
  if (all[BROUGHT_KEY] === place) return;
  const known = new Set(Object.entries(all).filter(([key]) => key.startsWith(PREFIX)).map(([, saved]) => (saved as Saved).folder));
  for (const { folder, files } of await drive.list()) {
    if (known.has(folder) || !files[RECORD_FILE]) continue;
    const text = await drive.read(files[RECORD_FILE]);
    const room = readRecord(text);
    if (!room || (await loadRoom(room.id))) continue;
    // Its tabs are gone: a room that was not finished stops here until the user continues it.
    const entry = entryOf({ ...room, tabs: {}, runningSince: null, status: isActive(room) ? 'stopped' : room.status });
    await keepSaved(room.id, { folder, files, moment: momentOf(entry), trash: false });
    await chrome.storage.local.set({ [roomKey(room.id)]: entry });
  }
  await chrome.storage.local.set({ [BROUGHT_KEY]: place });
}

/** The user can change the files, so one that is not a room is left alone. */
function readRecord(text: string): Room | null {
  try {
    const room = JSON.parse(text) as Room;
    return room.version === 2 && /^\w+$/.test(room.id) && Array.isArray(room.steps) && typeof room.question === 'string' ? room : null;
  } catch {
    return null;
  }
}

async function emptyTrash(): Promise<void> {
  const all = await chrome.storage.local.get(null);
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith(PREFIX) || !(value as Saved).trash) continue;
    const orLeave = (error: unknown): string[] => {
      if (error instanceof StorageError && ['gone', 'refused'].includes(error.reason)) return [];
      throw error;
    };
    // What is in the trash can still be read by whoever has its link, so that is closed first.
    for (const document of await drive.unshare(key.slice(PREFIX.length)).catch(orLeave)) await drive.trash(document).catch(orLeave);
    await drive.trash((value as Saved).folder).catch((error: unknown) => {
      if (!(error instanceof StorageError) || error.reason !== 'gone') throw error;
    });
    await chrome.storage.local.remove(key);
  }
}

let working: Promise<void> | null = null;
let again = false;

/** Saves all that is not safe yet. Calls that arrive meanwhile share one more pass. */
export function saveAll(): Promise<void> {
  if (working) {
    again = true;
    return working;
  }
  working = (async () => {
    do {
      again = false;
      await onePass();
    } while (again);
  })().finally(() => (working = null));
  return working;
}

async function onePass(): Promise<void> {
  if (!(await drive.isConnected())) return;
  // If Chrome closes in the middle, this goes on later.
  await chrome.alarms.create(SAVE_ALARM, { delayInMinutes: 5 });
  let problem: StorageError['reason'] | null = null;
  const attempt = async (work: () => Promise<void>): Promise<void> => {
    await work().catch((error: unknown) => (problem ??= error instanceof StorageError ? error.reason : 'network'));
  };
  await attempt(emptyTrash);
  await attempt(bringRooms);
  for (const room of await loadRooms()) {
    // Without access every other room would fail in the same way.
    if (problem === 'sign-in') break;
    await attempt(() => saveRoomFiles(room).catch(async (error: unknown) => {
      // Its folder is not there, or belongs to another account: the next time it gets a new one.
      if (error instanceof StorageError && error.reason === 'gone' && !room.textAway) await chrome.storage.local.remove(PREFIX + room.id);
      throw error;
    }));
  }
  await chrome.storage.local.set({ [PROBLEM_KEY]: problem });
  if (!problem) await chrome.alarms.clear(SAVE_ALARM);
}

/** A room was deleted. Without a copy in the storage there is nothing to do. */
export async function trashSaved(id: string): Promise<void> {
  const saved = await loadSaved(id);
  if (saved) await keepSaved(id, { ...saved, trash: true });
}

/** Finished rooms that are safe in the storage leave only their entry in the list here. */
export async function putAwayTexts(): Promise<void> {
  if (!(await drive.isConnected())) return;
  for (const room of await loadRooms()) {
    if (isActive(room) || room.textAway || (await loadSaved(room.id))?.moment !== momentOf(room)) continue;
    await chrome.storage.local.set({ [roomKey(room.id)]: entryOf(room) });
  }
}

/** The room with all its text, wherever it is. */
export async function wholeRoom(room: Room): Promise<Room> {
  if (!room.textAway) return room;
  const file = (await loadSaved(room.id))?.files[RECORD_FILE];
  if (!file) throw new StorageError('gone');
  const { steps } = JSON.parse(await drive.read(file)) as Room;
  return { ...room, steps, textAway: false };
}

export async function storageState(): Promise<{ connected: boolean; unsaved: number; problem: StorageError['reason'] | null }> {
  const connected = await drive.isConnected();
  const rooms = (await loadRooms()).filter((room) => room.steps.length > 0 && !room.textAway);
  const safe = await Promise.all(rooms.map(async (room) => (await loadSaved(room.id))?.moment === momentOf(room)));
  const problem = ((await chrome.storage.local.get(PROBLEM_KEY))[PROBLEM_KEY] as StorageError['reason'] | null | undefined) ?? null;
  return { connected, unsaved: safe.filter((done) => !done).length, problem: connected ? problem : null };
}

export const isSafe = async (id: string): Promise<boolean> => {
  const room = await loadRoom(id);
  return Boolean(room && (room.textAway || (await loadSaved(id))?.moment === momentOf(room)));
};
