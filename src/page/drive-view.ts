import { t, type MessageKey } from '../shared/i18n.ts';
import { CLIENT_ID } from '../storage/drive/google-app.ts';
import { firstPart, report, secondPart, TEST_KEY, type Check, type DriveTest } from '../storage/drive/test.ts';
import { byId, offerFile } from './dom.ts';

const CHECK_TEXT: Record<Check['name'], MessageKey> = {
  choose: 'driveChoose',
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
  first.disabled = !CLIENT_ID;
  draw(await read());
}
