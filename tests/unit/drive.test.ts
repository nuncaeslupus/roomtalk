import { beforeEach, expect, test, vi } from 'vitest';
import { drive, driveSettings, useChosenFolder, useFolder } from '../../src/storage/drive/index.ts';
import { chooseFolder } from '../../src/storage/drive/sign-in.ts';
import { firstPart, report, secondPart } from '../../src/storage/drive/test.ts';

interface PretendFile {
  name: string;
  parent: string | undefined;
  text: string;
  trashed: boolean;
  /** Marked as the folder that Roomtalk made. */
  own: boolean;
}

const BACK = 'https://extension.example/';
const files = new Map<string, PretendFile>();
const flows: URLSearchParams[] = [];
let good = '';
let tokens = 0;
let answerFlow: (query: URLSearchParams) => string;
let closedFolder = false;

function area(): object {
  const data: Record<string, unknown> = {};
  return {
    get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
    set: async (items: object) => void Object.assign(data, structuredClone(items)),
    remove: async (key: string) => void delete data[key],
  };
}

const json = (body: object, status = 200): Response => new Response(JSON.stringify(body), { status });
const refuse = (status: number, reason: string): Response => json({ error: { errors: [{ reason }] } }, status);

/** Behaves as Drive's web interface does for the few requests that we make. */
async function pretendDrive(address: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(address);
  if ((init.headers as Record<string, string>).Authorization !== `Bearer ${good}`) return refuse(401, 'authError');
  if (url.pathname.endsWith('/about')) return json({ user: { emailAddress: 'secret@example.com' } });
  if (url.pathname.endsWith('/generateIds')) return json({ ids: Array.from({ length: Number(url.searchParams.get('count')) }, () => crypto.randomUUID()) });

  if (url.searchParams.has('q')) return json({ files: [...files].filter(([, file]) => file.own && !file.trashed).map(([id]) => ({ id })) });

  const body = String(init.body ?? '');
  const parts = body.startsWith('--') ? body.split('\r\n') : [];
  const data = JSON.parse(parts[3] ?? (body || '{}')) as { id?: string; name?: string; parents?: string[]; trashed?: boolean; appProperties?: object };
  if (init.method === 'POST') {
    if (files.has(data.id!)) return refuse(409, 'fileIdInUse');
    if (closedFolder && data.parents?.[0] === 'chosen-secret') return refuse(404, 'notFound');
    files.set(data.id!, { name: data.name!, parent: data.parents?.[0], text: parts[7] ?? '', trashed: false, own: 'appProperties' in data });
    return json({ id: data.id });
  }
  const file = files.get(url.pathname.split('/').at(-1)!);
  if (!file) return refuse(404, 'notFound');
  if (init.method !== 'PATCH') return new Response(file.text);
  if (data.trashed) file.trashed = true;
  if (parts[7] !== undefined) file.text = parts[7];
  return json({});
}

beforeEach(() => {
  files.clear();
  flows.length = 0;
  closedFolder = false;
  answerFlow = (query) => {
    if (query.get('response_type') === 'token') good = `token-${++tokens}`;
    const answer = new URLSearchParams({ state: query.get('state')! });
    if (query.get('response_type') === 'token') answer.set('access_token', good);
    answer.set('expires_in', '3600');
    if (query.has('trigger_onepick')) answer.set('picked_file_ids', 'chosen-secret');
    return query.get('response_type') === 'token' ? `${BACK}#${answer}` : `${BACK}?${answer}`;
  };
  vi.stubGlobal('chrome', {
    storage: { local: area(), session: area() },
    identity: {
      getRedirectURL: () => BACK,
      launchWebAuthFlow: async ({ url }: { url: string }) => {
        const query = new URL(url).searchParams;
        flows.push(query);
        return answerFlow(query);
      },
    },
  });
  vi.stubGlobal('fetch', vi.fn(pretendDrive));
});

test('test_drive_asks_only_for_its_own_files', async () => {
  await drive.connect();
  await useChosenFolder();
  expect(new Set(flows.map((query) => query.get('scope')))).toEqual(new Set(['https://www.googleapis.com/auth/drive.file']));
});

test('test_drive_expired_access_is_renewed_once', async () => {
  await useFolder('chosen-secret', true);
  good = 'changed by Google';
  await drive.save({ id: 'a', name: 'chat.md', text: 'Pear' });
  expect(files.get('a')).toMatchObject({ text: 'Pear', parent: 'chosen-secret' });

  answerFlow = (query) => `${BACK}#${new URLSearchParams({ state: query.get('state')!, access_token: 'never good', expires_in: '3600' })}`;
  good = 'changed again';
  const before = flows.length;
  await expect(drive.save({ id: 'b', name: 'chat.md', text: 'Pear' })).rejects.toMatchObject({ reason: 'sign-in' });
  expect(flows.length - before).toBe(1);
});

test('test_drive_saving_twice_keeps_one_file_with_the_last_text', async () => {
  await useFolder('chosen-secret', true);
  await drive.save({ id: 'a', name: 'chat.md', text: 'Pear' });
  await drive.save({ id: 'a', name: 'chat.md', text: 'Pear\r\n\r\nApple ñ' });
  expect(files.size).toBe(1);
  await drive.save({ id: 'a', name: 'chat.md', text: 'Plum ñ' });
  expect(await drive.read('a')).toBe('Plum ñ');
});

test('test_drive_answer_for_another_request_is_refused', async () => {
  answerFlow = () => `${BACK}#picked_file_ids=stolen&state=other&expires_in=3600`;
  await expect(chooseFolder()).rejects.toMatchObject({ reason: 'refused' });
});

test('test_drive_report_has_no_names', async () => {
  const done = await secondPart(await firstPart());
  const text = report(done);
  expect(JSON.parse(text)).toMatchObject({ drive_checks_passed: 5 });
  expect(text).not.toMatch(/secret|token-/);
  expect([...files.values()].filter((file) => !file.trashed).map((file) => file.name)).toEqual(['Roomtalk']);
});

test('test_drive_finds_its_own_folder_again', async () => {
  await drive.connect();
  const { folder } = (await driveSettings())!;
  await drive.disconnect();
  await drive.connect();
  expect(await driveSettings()).toMatchObject({ folder, chosen: false });
  expect(files.size).toBe(1);
});

test('test_drive_keeps_the_old_folder_when_the_chosen_one_is_closed', async () => {
  await drive.connect();
  const before = await driveSettings();
  closedFolder = true;
  await expect(useChosenFolder()).rejects.toMatchObject({ reason: 'gone' });
  expect(await driveSettings()).toEqual(before);
  closedFolder = false;
  await useChosenFolder();
  expect(await driveSettings()).toMatchObject({ folder: 'chosen-secret', chosen: true });
});
