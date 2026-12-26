import { storageState } from '../core/saver.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { drive, driveSettings, useChosenFolder } from '../storage/drive/index.ts';
import { CLIENT_ID } from '../storage/drive/google-app.ts';
import { firstPart, report, secondPart, TEST_KEY, type Check, type DriveTest } from '../storage/drive/test.ts';
import { StorageError } from '../storage/types.ts';
import { byId, offerFile } from './dom.ts';

const CHECK_TEXT: Record<Check['name'], MessageKey> = {
  connect: 'driveConnect',
  create: 'driveCreate',
  change: 'driveChange',
  read: 'driveRead',
  trash: 'driveTrash',
};

function draw(test: DriveTest | undefined): void {
  const half = Boolean(test?.file);
  byId('drive-first').hidden = half;
  byId('drive-second').hidden = byId('drive-close').hidden = !half;
  byId('drive-checks').replaceChildren(
    ...(test?.checks ?? []).map((check) => {
      const line = document.createElement('li');
      line.className = check.ok ? 'good' : 'bad';
      line.textContent = t(CHECK_TEXT[check.name]);
      return line;
    }),
  );
  byId('drive-file').hidden = !test || half;
  if (test && !half) offerFile('drive-file', 'roomtalk-drive-test.json', report(test));
}

async function drawState(): Promise<void> {
  const { connected, unsaved, problem } = await storageState();
  const text: MessageKey =
    !connected ? 'driveOff'
    : problem === 'sign-in' ? 'driveSignIn'
    : problem === 'full' ? 'driveFull'
    : problem === 'gone' ? 'driveGone'
    : problem ? 'driveProblem'
    : unsaved ? 'savingInDrive'
    : (await driveSettings())?.chosen ? 'driveOnChosen'
    : 'driveOnOwn';
  byId('drive-state').textContent = t(text);
  byId('drive-disconnect').hidden = !connected;
  byId('drive-connect').hidden = connected && !['sign-in', 'gone'].includes(problem ?? '');
}

export async function setUpDrive(): Promise<void> {
  const read = async (): Promise<DriveTest | undefined> =>
    (await chrome.storage.local.get(TEST_KEY))[TEST_KEY] as DriveTest | undefined;
  const run = async (button: HTMLButtonElement, work: () => Promise<DriveTest>): Promise<void> => {
    button.disabled = true;
    byId('drive-cancelled').hidden = true;
    await work().then(draw, () => (byId('drive-cancelled').hidden = false));
    button.disabled = false;
  };
  const first = byId<HTMLButtonElement>('drive-first');
  const second = byId<HTMLButtonElement>('drive-second');
  first.addEventListener('click', () => void run(first, firstPart));
  second.addEventListener('click', () => void run(second, async () => secondPart((await read())!)));
  const connect = byId<HTMLButtonElement>('drive-connect');
  const choose = byId<HTMLButtonElement>('drive-choose');
  const ask = async (work: () => Promise<void>): Promise<void> => {
    const message = byId('drive-cancelled');
    connect.disabled = choose.disabled = message.hidden = true;
    await work().catch((error: unknown) => {
      const closed = error instanceof StorageError && ['gone', 'refused'].includes(error.reason);
      message.textContent = t(closed ? 'driveClosed' : 'driveCancelled');
      message.hidden = false;
    });
    connect.disabled = choose.disabled = false;
  };
  connect.addEventListener('click', () => void ask(drive.connect));
  choose.addEventListener('click', () => void ask(useChosenFolder));
  byId('drive-disconnect').addEventListener('click', () => void drive.disconnect());
  chrome.storage.local.onChanged.addListener(() => void drawState());
  void drawState();
  first.disabled = connect.disabled = choose.disabled = !CLIENT_ID;
  draw(await read());
}
