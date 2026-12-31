import { beforeEach, expect, test, vi } from 'vitest';
import type { Room } from '../../src/core/room.ts';
import { isSafe, putAwayTexts, saveAll, storageState, trashSaved, wholeRoom } from '../../src/core/saver.ts';
import { loadRoom, removeRoom, saveRoom } from '../../src/core/store.ts';
import { StorageError, type StoredFile } from '../../src/storage/types.ts';
import { playResearch, researchRoom } from './research-room.ts';
import { play, roomOf } from './rooms.ts';

const storage = vi.hoisted(() => ({
  files: new Map<string, { name: string; folder?: string; text?: string }>(),
  trashed: [] as string[],
  unshared: [] as string[],
  connected: true,
  /** Fails at this call and at all that follow. */
  failsAt: Infinity,
  reason: 'network' as 'network' | 'gone',
  calls: 0,
}));

vi.mock('../../src/storage/drive/index.ts', () => {
  const call = (): void => {
    if (++storage.calls >= storage.failsAt) throw new StorageError(storage.reason);
  };
  return {
    drive: {
      isConnected: async () => storage.connected,
      place: async () => 'here',
      list: async () => {
        call();
        const all = [...storage.files];
        return all.filter(([, file]) => file.text === undefined).map(([folder]) => ({
          folder, files: Object.fromEntries(all.filter(([, file]) => file.folder === folder).map(([id, file]) => [file.name, id])),
        }));
      },
      newIds: async (count: number) => {
        call();
        return Array.from({ length: count }, () => crypto.randomUUID());
      },
      save: async ({ id, ...file }: StoredFile) => {
        call();
        storage.files.set(id, file);
      },
      unshare: async (room: string) => {
        call();
        storage.unshared.push(room);
        return [];
      },
      saveDocument: async () => {
        call();
        return 'document';
      },
      read: async (id: string) => storage.files.get(id)!.text,
      trash: async (id: string) => {
        call();
        storage.trashed.push(id);
      },
    },
  };
});

let data: Record<string, unknown>;

beforeEach(() => {
  data = {};
  storage.files.clear();
  Object.assign(storage, { trashed: [], unshared: [], connected: true, failsAt: Infinity, reason: 'network', calls: 0 });
  vi.stubGlobal('chrome', {
    alarms: { create: async () => {}, clear: async () => true },
    storage: {
      local: {
        get: async (key: string | null) => structuredClone(key === null ? data : key in data ? { [key]: data[key] } : {}),
        set: async (items: object) => void Object.assign(data, structuredClone(items)),
        remove: async (key: string) => void delete data[key],
      },
    },
  });
});

const finished = (): Room => play(roomOf(), (turn) => `Answer ${turn}`);
const answers = (room: Room): (string | null)[] => room.steps.map((step) => step.answer);

test('test_text_is_removed_only_after_the_storage_confirms', async () => {
  const room = finished();
  let lost = 0;
  let saved = false;
  for (let failsAt = 1; !saved; failsAt++) {
    data = {};
    storage.files.clear();
    Object.assign(storage, { failsAt, calls: 0 });
    await saveRoom(room);
    await saveAll();
    await putAwayTexts();
    const kept = (await loadRoom(room.id))!;
    saved = kept.textAway;
    const found = answers(await wholeRoom(kept));
    lost += answers(room).filter((answer, index) => answer !== found[index]).length;
  }
  expect(storage.failsAt).toBeGreaterThan(5);
  expect(lost).toBe(0);
});

test('test_interrupted_save_makes_no_second_folder', async () => {
  await saveRoom(finished());
  storage.failsAt = 5;
  await saveAll();
  expect((await storageState()).problem).toBe('network');
  storage.failsAt = Infinity;
  await saveAll();
  expect(await storageState()).toEqual({ connected: true, unsaved: 0, problem: null });
  expect([...storage.files.values()].map((file) => file.name).sort()).toEqual([
    expect.stringMatching(/^\d{4}-\d\d-\d\d Secret question \(\w{4}\)$/), 'chat-chatgpt.md', 'chat-gemini.md', 'room.json', 'room.md',
  ]);
});

test('test_room_is_saved_again_only_when_something_changed', async () => {
  const room = finished();
  await saveRoom({ ...room, status: 'running', steps: room.steps.slice(0, 2) });
  await saveAll();
  const calls = storage.calls;
  await saveAll();
  expect(storage.calls).toBe(calls);
  await saveRoom(room);
  expect(await isSafe(room.id)).toBe(false);
  await saveAll();
  expect(await isSafe(room.id)).toBe(true);
  expect([...storage.files.values()].find((file) => file.name === 'room.md')!.text).toContain(`Answer ${room.steps.length}`);
});

test('test_missing_folder_gets_a_new_one', async () => {
  const room = finished();
  await saveRoom({ ...room, steps: room.steps.slice(0, 2) });
  await saveAll();
  const before = [...storage.files.keys()];
  await saveRoom(room);
  Object.assign(storage, { failsAt: storage.calls + 1, reason: 'gone' });
  await saveAll();
  storage.failsAt = Infinity;
  await saveAll();
  expect(await isSafe(room.id)).toBe(true);
  expect(storage.files.size).toBe(before.length * 2);
});

test('test_deleted_room_goes_to_the_trash_of_the_storage', async () => {
  const room = finished();
  await saveRoom(room);
  await saveAll();
  const [folder] = [...storage.files].find(([, file]) => file.text === undefined)!;
  await trashSaved(room.id);
  await removeRoom(room.id);
  await saveAll();
  expect(storage.trashed).toEqual([folder]);
  expect(storage.unshared).toEqual([room.id]);
  expect(data).toEqual({ storageProblem: null, broughtFrom: 'here' });
});

test('test_nothing_is_sent_or_removed_without_a_storage', async () => {
  const room = finished();
  await saveRoom(room);
  storage.connected = false;
  await saveAll();
  await putAwayTexts();
  expect(storage.calls).toBe(0);
  expect(answers((await loadRoom(room.id))!)).toEqual(answers(room));
});

test('test_new_installation_lists_the_rooms_of_the_storage', async () => {
  const room = finished();
  await saveRoom(room);
  await saveAll();
  storage.files.set('odd', { name: 'Holidays' }).set('odd-file', { name: 'room.json', folder: 'odd', text: 'not a room' });
  data = {};
  await saveAll();
  const entry = (await loadRoom(room.id))!;
  expect(entry).toMatchObject({ question: room.question, status: 'done', textAway: true });
  expect(answers(await wholeRoom(entry))).toEqual(answers(room));
  expect(Object.keys(data).filter((key) => key.startsWith('room:'))).toHaveLength(1);
  const { calls } = storage;
  await saveAll();
  expect(storage.calls).toBe(calls);
});

test('test_archiving_a_room_whose_text_is_away_reaches_the_storage', async () => {
  const room = finished();
  await saveRoom(room);
  await saveAll();
  await putAwayTexts();
  await saveRoom({ ...(await loadRoom(room.id))!, archived: true });
  await saveAll();
  const record = JSON.parse([...storage.files.values()].find((file) => file.name === 'room.json')!.text!) as Room;
  expect(record.archived).toBe(true);
  expect(answers(record)).toEqual(answers(room));
});

test('test_research_sends_only_the_files_that_changed_and_comes_back_whole', async () => {
  const room = playResearch(researchRoom({ rounds: 1 })).room;
  const before = { ...room, status: 'running' as const, steps: room.steps.slice(0, 6) };
  await saveRoom(before);
  await saveAll();
  const calls = storage.calls;
  await saveRoom({ ...room, status: 'done' });
  await saveAll();
  // The look at what is there is one more; the topic did not change, the document, the page and the record did, and the document for the phone is always written.
  expect(storage.calls - calls).toBe(4);
  await putAwayTexts();
  const entry = (await loadRoom(room.id))!;
  expect(entry.steps.every((step) => !step.answer)).toBe(true);
  expect((await wholeRoom(entry)).steps).toEqual(room.steps);
});

test('test_room_removed_with_the_extension_comes_back_with_the_chat_of_its_last_message', async () => {
  const room = finished();
  const open = (chatId: string | null): Room => ({
    ...room, status: 'running', steps: room.steps.map((step, index) => (index === room.steps.length - 1 ? { ...step, phase: 'sent', answer: null, chatId } : step)),
  });
  await saveRoom(open(null));
  await saveAll();
  // The address of the chat arrives later than the message. Then the save breaks after its first file.
  await saveRoom(open('late'));
  storage.failsAt = storage.calls + 2;
  await saveAll();
  storage.failsAt = Infinity;
  data = {};
  await saveAll();
  const entry = (await loadRoom(room.id))!;
  expect(entry).toMatchObject({ status: 'stopped', textAway: true });
  expect((await wholeRoom(entry)).steps.at(-1)).toMatchObject({ chatId: 'late', answer: null });
});
