import { storageState } from '../core/saver.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { drive, driveSettings, useChosenFolder } from '../storage/drive/index.ts';
import { CLIENT_ID } from '../storage/drive/google-app.ts';
import { StorageError } from '../storage/types.ts';
import { byId } from './dom.ts';

const needsConnecting = (problem: string | null): boolean => problem === 'sign-in' || problem === 'gone';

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
  // Always in sight: where the rooms are, and what to do if they are not safe.
  const isFine = connected && !problem;
  byId('drive-notice').hidden = isFine;
  byId('drive-notice-text').textContent = t(connected ? text : 'driveOffShort');
  byId('drive-notice-connect').textContent = t(connected ? 'driveConnect' : 'driveSaveThere');
  byId('drive-notice-connect').hidden = connected && !needsConnecting(problem);
  byId('drive-short').textContent = isFine ? t(unsaved ? 'savingInDrive' : 'savedInDrive') : '';
  byId('drive-intro').hidden = connected;
  byId('drive-disconnect').hidden = !connected;
  byId('drive-connect').hidden = connected && !needsConnecting(problem);
}

export function setUpDrive(): void {
  const connect = byId<HTMLButtonElement>('drive-connect');
  const notice = byId<HTMLButtonElement>('drive-notice-connect');
  const choose = byId<HTMLButtonElement>('drive-choose');
  const ask = async (work: () => Promise<void>): Promise<void> => {
    const messages = document.querySelectorAll<HTMLElement>('.drive-error');
    connect.disabled = choose.disabled = notice.disabled = true;
    for (const message of messages) message.hidden = true;
    await work().catch((error: unknown) => {
      const closed = error instanceof StorageError && ['gone', 'refused'].includes(error.reason);
      for (const message of messages) {
        message.textContent = t(closed ? 'driveClosed' : 'driveCancelled');
        message.hidden = false;
      }
    });
    connect.disabled = choose.disabled = notice.disabled = false;
  };
  for (const button of [connect, notice]) button.addEventListener('click', () => void ask(drive.connect));
  choose.addEventListener('click', () => void ask(useChosenFolder));
  byId('drive-disconnect').addEventListener('click', () => void drive.disconnect());
  chrome.storage.local.onChanged.addListener(() => void drawState());
  void drawState();
  connect.disabled = choose.disabled = notice.disabled = !CLIENT_ID;
}
