/**
 * The owner's test of the real Drive, in two parts with Chrome closed in between.
 * Its result has no names, addresses or IDs.
 */
import { StorageError } from '../types.ts';
import { drive, makeOwnFolder, useFolder } from './index.ts';
import { access, chooseFolder } from './sign-in.ts';

export const TEST_KEY = 'driveTest';
const SESSION_KEY = 'driveTestOpen';

export interface Check {
  name: 'choose' | 'create' | 'change' | 'read' | 'trash';
  ok: boolean;
  /** How it worked, or why it did not. */
  detail: string;
}

export interface DriveTest {
  version: 1;
  file: string | null;
  checks: Check[];
}

async function check(checks: Check[], name: Check['name'], work: () => Promise<string>): Promise<boolean> {
  const result = await work().then(
    (detail) => ({ name, ok: true, detail }),
    (error: unknown) => ({ name, ok: false, detail: error instanceof StorageError ? error.message : 'unexpected' }),
  );
  checks.push(result);
  return result.ok;
}

/** Google does not say whether files can be created in a chosen folder, so both ways of asking are tried. */
async function chooseAndCreate(checks: Check[], file: { id: string }): Promise<boolean> {
  const failures: string[] = [];
  for (const way of ['code', 'token'] as const) {
    try {
      const folder = await chooseFolder(way);
      if (!folder) throw new StorageError('refused', 'no folder came back');
      await access(null, true);
      await useFolder(folder, true);
      file.id = (await drive.newIds(1))[0]!;
      await drive.save({ id: file.id, name: 'roomtalk-test.md', text: 'first' });
      checks.push({ name: 'choose', ok: true, detail: way }, { name: 'create', ok: true, detail: 'in the chosen folder' });
      return true;
    } catch (error) {
      if (error instanceof StorageError && error.reason === 'cancelled') throw error;
      failures.push(`${way}: ${error instanceof StorageError ? error.message : 'unexpected'}`);
    }
  }
  checks.push({ name: 'choose', ok: false, detail: failures.join('; ') });
  return check(checks, 'create', async () => {
    await access(null, true);
    await makeOwnFolder();
    file.id = (await drive.newIds(1))[0]!;
    await drive.save({ id: file.id, name: 'roomtalk-test.md', text: 'first' });
    return 'in its own folder';
  });
}

export async function firstPart(): Promise<DriveTest> {
  const checks: Check[] = [];
  const file = { id: '' };
  if (await chooseAndCreate(checks, file)) {
    await check(checks, 'change', async () => {
      await drive.save({ id: file.id, name: 'roomtalk-test.md', text: 'second' });
      return '';
    });
  }
  const test: DriveTest = { version: 1, file: file.id || null, checks };
  await chrome.storage.session.set({ [SESSION_KEY]: true });
  await chrome.storage.local.set({ [TEST_KEY]: test });
  return test;
}

export async function secondPart(test: DriveTest): Promise<DriveTest> {
  const checks = [...test.checks];
  const sameSession = SESSION_KEY in (await chrome.storage.session.get(SESSION_KEY));
  await check(checks, 'read', async () => {
    if ((await drive.read(test.file!)) !== 'second') throw new StorageError('refused', 'old text');
    return sameSession ? 'without closing Chrome' : 'after closing Chrome';
  });
  await check(checks, 'trash', async () => {
    await drive.trash(test.file!);
    return '';
  });
  const done: DriveTest = { version: 1, file: null, checks };
  await chrome.storage.local.set({ [TEST_KEY]: done });
  return done;
}

export const report = ({ checks }: DriveTest): string =>
  JSON.stringify({ version: 1, drive_checks_passed: checks.filter((item) => item.ok).length, checks }, null, 2);
