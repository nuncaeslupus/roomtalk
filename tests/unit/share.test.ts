import { beforeEach, expect, test, vi } from 'vitest';
import { sharedOf, sharedPage, shareRoom, stopSharing } from '../../src/core/share.ts';
import { fullRun } from './research-room.ts';
import { play, roomOf } from './rooms.ts';

interface PretendDocument {
  id: string;
  name: string;
  parents: string[];
  trashed: boolean;
  appProperties: Record<string, string>;
  permissions: { id: string; type: string }[];
  html: string;
}

let documents: PretendDocument[];
let asked: { method: string; path: string; body: unknown }[];
let forbids: boolean;

/** The part of Drive's web interface that sharing uses. */
async function pretendDrive(address: string, init: RequestInit = {}): Promise<Response> {
  const { pathname, searchParams } = new URL(address);
  const method = init.method ?? 'GET';
  const text = String(init.body ?? '');
  const parts = text.startsWith('--') ? text.split('\r\n') : [];
  const body = JSON.parse(parts[3] ?? (text || '{}')) as Partial<PretendDocument>;
  asked.push({ method, path: pathname, body });
  if (method === 'GET') {
    const room = /value='(\w+)'/.exec(searchParams.get('q')!)![1];
    return Response.json({ files: documents.filter((item) => item.appProperties.sharedRoom === room) });
  }
  const id = /files\/([^/]+)/.exec(pathname)?.[1];
  const document = documents.find((item) => item.id === id);
  if (pathname.includes('/permissions')) {
    if (forbids) return Response.json({ error: { errors: [{ reason: 'publishOutNotPermitted' }] } }, { status: 403 });
    document!.permissions = method === 'DELETE' ? document!.permissions.filter((item) => !pathname.endsWith(item.id)) : [...document!.permissions, { id: 'anyoneWithLink', type: 'anyone' }];
    return method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ id: 'anyoneWithLink' });
  }
  if (method === 'PATCH') {
    Object.assign(document!, body, { html: parts[7] });
    return Response.json({ id });
  }
  documents.push({ trashed: false, permissions: [{ id: 'me', type: 'user' }], ...body, id: `document-${documents.length + 1}`, html: parts[7]! } as PretendDocument);
  return Response.json({ id: documents.at(-1)!.id });
}

beforeEach(() => {
  documents = [];
  asked = [];
  forbids = false;
  const area = (data: Record<string, unknown>): object => ({ get: async (key: string) => (key in data ? { [key]: data[key] } : {}) });
  vi.stubGlobal('chrome', { storage: {
    local: area({ drive: { folder: 'roomtalk', chosen: false, account: null } }),
    session: area({ driveToken: { value: 'pretend', expires: Date.now() + 3_600_000 } }),
  } });
  vi.stubGlobal('fetch', vi.fn(pretendDrive));
});

const room = play(roomOf({ rounds: 1 }), (turn) => `Pear ${turn}`);
const isPublic = (): boolean => documents[0]!.permissions.some(({ type }) => type === 'anyone');

test('test_share_only_looking_makes_nothing', async () => {
  expect(await sharedOf(room)).toBeNull();
  expect(asked.every(({ method }) => method === 'GET')).toBe(true);
});

test('test_share_is_read_only_and_hidden_from_searches', async () => {
  const { address } = await shareRoom(room);
  expect(address).toBe('https://docs.google.com/document/d/document-1/view');
  expect(asked.find(({ path }) => path.endsWith('/permissions'))!.body).toEqual({ type: 'anyone', role: 'reader', allowFileDiscovery: false });
  expect(documents[0]).toMatchObject({ parents: ['roomtalk'], mimeType: 'application/vnd.google-apps.document' });
  expect(documents[0]!.html).toContain('Pear 2');
});

test('test_share_again_keeps_the_link_and_adds_the_new_answers', async () => {
  const short = { ...room, steps: room.steps.slice(0, 1) };
  const { address } = await shareRoom(short);
  expect(await sharedOf(room)).toEqual({ address, isOld: true });
  expect(documents[0]!.html).not.toContain('Pear 2');
  expect(await shareRoom(room)).toEqual({ address, isOld: false });
  expect(await sharedOf(room)).toEqual({ address, isOld: false });
  expect(documents).toHaveLength(1);
  expect(documents[0]!.html).toContain('Pear 2');
});

test('test_share_stops_also_for_a_document_in_the_trash', async () => {
  await shareRoom(room);
  documents[0]!.trashed = true;
  await stopSharing(room);
  expect(isPublic()).toBe(false);
  expect(documents[0]!.permissions).toEqual([{ id: 'me', type: 'user' }]);
});

test('test_share_that_google_forbids_is_not_called_shared', async () => {
  forbids = true;
  await expect(shareRoom(room)).rejects.toMatchObject({ reason: 'refused' });
  expect(await sharedOf(room)).toBeNull();
});

test('test_share_page_has_the_answers_and_nothing_active', () => {
  const page = sharedPage(play(roomOf({ rounds: 1, question: 'Which <b>fruit</b>?' }), () => '| a | b |\n|---|---|\n| <script>x</script> | ![p](https://example.com/a.png) |'));
  expect(page).toContain('<table border="1">');
  expect(page).not.toMatch(/<script|<img|<b>/);
  const research = sharedPage(fullRun());
  expect(research).toContain('Long answer 1');
  expect(research).not.toMatch(/<script|@anchor|<!--/);
});
