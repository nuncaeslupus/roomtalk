import { storageState } from '../core/saver.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { drive, driveSettings, useChosenFolder } from '../storage/drive/index.ts';
import { CLIENT_ID } from '../storage/drive/google-app.ts';
import { StorageError } from '../storage/types.ts';
import { byId } from './dom.ts';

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
  byId('drive-intro').hidden = connected;
  byId('drive-disconnect').hidden = !connected;
  byId('drive-connect').hidden = connected && !['sign-in', 'gone'].includes(problem ?? '');
}

export function setUpDrive(): void {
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
  connect.disabled = choose.disabled = !CLIENT_ID;
}
