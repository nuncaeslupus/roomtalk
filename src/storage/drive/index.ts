/** Google Drive, through its web interface. */
import { StorageError, type SharedDocument, type StoragePlugin, type StoredFile, type StoredRoom } from '../types.ts';
import { access, chooseFolder, forgetAccess } from './sign-in.ts';

const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const DOCUMENT_TYPE = 'application/vnd.google-apps.document';
const SETTINGS_KEY = 'drive';
const CALL_MS = 2 * 60_000;

export interface DriveSettings {
  folder: string;
  /** Chosen by the user, or made by Roomtalk. */
  chosen: boolean;
  /** Which Google account to ask without bothering the user. It never leaves the browser. */
  account: string | null;
}

export async function driveSettings(): Promise<DriveSettings | null> {
  return ((await chrome.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY] as DriveSettings | undefined) ?? null;
}

export async function call(url: string, init: RequestInit = {}, interactive = false): Promise<Response> {
  const account = (await driveSettings())?.account ?? null;
  for (let attempt = 1; ; attempt++) {
    const headers = { ...(init.headers as Record<string, string>), Authorization: `Bearer ${await access(account, interactive)}` };
    // Without an end, a call that hangs would keep every later save waiting.
    const answer = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(CALL_MS) }).catch(() => {
      throw new StorageError('network');
    });
    if (answer.ok) return answer;
    // Access can end before its time, for example when the user changes the password.
    if (answer.status === 401 && attempt === 1) {
      await forgetAccess();
      continue;
    }
    throw await problem(answer);
  }
}

async function problem(answer: Response): Promise<StorageError> {
  const body = (await answer.json().catch(() => null)) as { error?: { errors?: { reason?: string }[] } } | null;
  const reason = body?.error?.errors?.[0]?.reason ?? '';
  const detail = `${answer.status} ${reason}`.trim();
  if (answer.status === 401) return new StorageError('sign-in', detail);
  if (answer.status === 404) return new StorageError('gone', detail);
  if (reason === 'storageQuotaExceeded') return new StorageError('full', detail);
  if (answer.status === 429 || answer.status >= 500 || /rateLimit/i.test(reason)) return new StorageError('network', detail);
  return new StorageError('refused', detail);
}

function withText(data: object, name: string, text: string): RequestInit {
  const mark = `roomtalk-${crypto.randomUUID()}`;
  const type = name.endsWith('.md') ? 'text/markdown' : name.endsWith('.html') ? 'text/html' : 'application/json';
  return {
    headers: { 'Content-Type': `multipart/related; boundary=${mark}` },
    body: [
      `--${mark}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(data)}\r\n`,
      `--${mark}\r\nContent-Type: ${type}; charset=UTF-8\r\n\r\n${text}\r\n--${mark}--`,
    ].join(''),
  };
}

const asJson = (data: object): RequestInit => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

export async function newIds(count: number): Promise<string[]> {
  const answer = await call(`${FILES}/generateIds?count=${count}&space=drive&fields=ids`);
  return ((await answer.json()) as { ids: string[] }).ids;
}

export async function save({ id, name, folder, text }: StoredFile): Promise<void> {
  const parent = folder ?? (await driveSettings())?.folder;
  if (!parent) throw new StorageError('sign-in');
  const data = { id, name, parents: [parent], ...(text === undefined && { mimeType: FOLDER_TYPE }) };
  try {
    await (text === undefined
      ? call(`${FILES}?fields=id`, { method: 'POST', ...asJson(data) })
      : call(`${UPLOAD}?uploadType=multipart&fields=id`, { method: 'POST', ...withText(data, name, text) }));
  } catch (error) {
    // It is already there: a first save, or one whose answer got lost.
    if (!(error instanceof StorageError) || !error.detail.startsWith('409')) throw error;
    if (text !== undefined) {
      await call(`${UPLOAD}/${id}?uploadType=multipart&fields=id`, { method: 'PATCH', ...withText({ name }, name, text) });
    }
  }
}

async function saveDocument({ id, name, folder, html, marks }: Parameters<StoragePlugin['saveDocument']>[0]): Promise<string> {
  const change = id && (await call(`${UPLOAD}/${id}?uploadType=multipart&fields=id`, { method: 'PATCH', ...withText({ name, appProperties: marks }, 'document.html', html) }).catch((error: unknown) => {
    // The user can throw it away: then it is made again.
    if (error instanceof StorageError && error.reason === 'gone') return null;
    throw error;
  }));
  const answer = change || (await call(`${UPLOAD}?uploadType=multipart&fields=id`, { method: 'POST', ...withText({ name, parents: [folder], mimeType: DOCUMENT_TYPE, appProperties: marks }, 'document.html', html) }));
  return ((await answer.json()) as { id?: string }).id ?? id ?? '';
}

interface FoundDocument {
  id: string;
  trashed?: boolean;
  appProperties?: Record<string, string>;
  permissions?: { id: string; type: string }[];
}

const isOpen = ({ type }: { type: string }): boolean => type === 'anyone';

/** Only Roomtalk sees its marks, so they say which room a document is for. */
async function documentsOf(room: string): Promise<FoundDocument[]> {
  const search = new URLSearchParams({
    q: `appProperties has { key='sharedRoom' and value='${room}' }`, orderBy: 'createdTime', fields: 'files(id,trashed,appProperties,permissions(id,type))',
  });
  return ((await (await call(`${FILES}?${search}`)).json()) as { files: FoundDocument[] }).files;
}

async function shared(room: string): Promise<SharedDocument | null> {
  const found = (await documentsOf(room)).find(({ trashed }) => !trashed);
  return found ? { id: found.id, isPublic: (found.permissions ?? []).some(isOpen), answers: Number(found.appProperties?.answers) } : null;
}

async function share(document: string): Promise<void> {
  // With the link only: searches do not find it.
  await call(`${FILES}/${document}/permissions?fields=id`, { method: 'POST', ...asJson({ type: 'anyone', role: 'reader', allowFileDiscovery: false }) });
}

async function unshare(room: string): Promise<string[]> {
  const documents = await documentsOf(room);
  for (const { id, permissions = [] } of documents) {
    for (const permission of permissions.filter(isOpen)) await call(`${FILES}/${id}/permissions/${permission.id}`, { method: 'DELETE' });
  }
  return documents.map(({ id }) => id);
}

export async function useFolder(folder: string, chosen: boolean): Promise<void> {
  const answer = await call('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)');
  const account = ((await answer.json()) as { user?: { emailAddress?: string } }).user?.emailAddress ?? null;
  await chrome.storage.local.set({ [SETTINGS_KEY]: { folder, chosen, account } satisfies DriveSettings });
}

/** Marks the folder that Roomtalk made, so that it is found again whatever its name and place. */
const OWN = { roomtalk: 'folder' };

async function useOwnFolder(): Promise<void> {
  const query = "appProperties has { key='roomtalk' and value='folder' } and trashed = false";
  const answer = await call(`${FILES}?${new URLSearchParams({ q: query, orderBy: 'createdTime', fields: 'files(id)' })}`);
  let id = ((await answer.json()) as { files: { id: string }[] }).files[0]?.id;
  if (!id) {
    id = (await newIds(1))[0]!;
    await call(`${FILES}?fields=id`, { method: 'POST', ...asJson({ id, name: 'Roomtalk', mimeType: FOLDER_TYPE, appProperties: OWN }) });
  }
  await useFolder(id, false);
}

async function isThere(folder: string): Promise<boolean> {
  const answer = await call(`${FILES}/${folder}?fields=trashed`).catch(() => null);
  return answer !== null && !((await answer.json()) as { trashed?: boolean }).trashed;
}

/** Uses a folder that the user already has. Google may not let us write in it, so that is tried first. */
export async function useChosenFolder(): Promise<void> {
  const folder = await chooseFolder();
  await access(null, true);
  const [id] = await newIds(1);
  await save({ id: id!, name: 'roomtalk-test.md', folder, text: '' });
  await drive.trash(id!);
  await useFolder(folder, true);
}

interface Found {
  id: string;
  name: string;
  parents?: string[];
}

async function find(query: string): Promise<Found[]> {
  const found: Found[] = [];
  let next: string | undefined;
  do {
    const search = new URLSearchParams({ q: query, pageSize: '1000', fields: 'nextPageToken,files(id,name,parents)', ...(next && { pageToken: next }) });
    const page = (await (await call(`${FILES}?${search}`)).json()) as { files: Found[]; nextPageToken?: string };
    found.push(...page.files);
    next = page.nextPageToken;
  } while (next);
  return found;
}

/** Google shows us only what Roomtalk made. */
async function list(): Promise<StoredRoom[]> {
  const settings = await driveSettings();
  if (!settings) return [];
  const folders = await find(`'${settings.folder}' in parents and mimeType = '${FOLDER_TYPE}' and trashed = false`);
  if (!folders.length) return [];
  const rooms = new Map(folders.map(({ id }): [string, StoredRoom] => [id, { folder: id, files: {} }]));
  for (const { id, name, parents } of await find(`mimeType != '${FOLDER_TYPE}' and trashed = false`)) {
    const room = rooms.get(parents?.[0] ?? '');
    if (room) room.files[name] = id;
  }
  return [...rooms.values()];
}

export const drive: StoragePlugin = {
  id: 'drive',
  async connect() {
    const before = await driveSettings();
    await access(before?.account ?? null, true);
    await (before?.chosen && (await isThere(before.folder)) ? useFolder(before.folder, true) : useOwnFolder());
  },
  async disconnect() {
    await forgetAccess();
    await chrome.storage.local.remove(SETTINGS_KEY);
  },
  isConnected: async () => (await driveSettings()) !== null,
  place: async () => (await driveSettings())?.folder ?? null,
  newIds,
  save,
  saveDocument,
  shared,
  share,
  unshare,
  list,
  read: async (id) => (await call(`${FILES}/${id}?alt=media`)).text(),
  trash: async (id) => {
    await call(`${FILES}/${id}?fields=id`, { method: 'PATCH', ...asJson({ trashed: true }) });
  },
};
