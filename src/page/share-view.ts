/** The window that makes a conversation public, after a warning, and gives its link. */
import type { Room } from '../core/room.ts';
import { sharedOf, shareRoom, stopSharing, type Shared } from '../core/share.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { drive } from '../storage/drive/index.ts';
import { StorageError } from '../storage/types.ts';
import { byId } from './dom.ts';

const PROBLEMS: Record<StorageError['reason'], MessageKey> = {
  'sign-in': 'driveSignIn', cancelled: 'driveCancelled', full: 'driveFull', gone: 'shareRefused', refused: 'shareRefused', network: 'shareNetwork',
};

type View = 'busy' | 'connect' | 'private' | 'stopped' | 'failed' | Shared;

function draw(view: View, text: MessageKey): void {
  const shared = typeof view === 'object' ? view : null;
  const canShare = view === 'private' || view === 'stopped';
  byId('share-text').textContent = t(text);
  byId('share-link').hidden = byId('share-open').hidden = byId('share-stop').hidden = !shared;
  byId('share-connect').hidden = view !== 'connect';
  byId('share-yes').hidden = !canShare && !shared?.isOld;
  byId('share-yes').textContent = t(shared ? 'shareUpdate' : 'shareYes');
  byId('share-close').textContent = t(canShare || view === 'connect' ? 'shareCancel' : 'shareClose');
  byId('share-copy').textContent = t('shareCopy');
  if (!shared) return;
  byId<HTMLInputElement>('share-address').value = shared.address;
  byId<HTMLAnchorElement>('share-open').href = shared.address;
}

const drawShared = (shared: Shared | null): void =>
  shared ? draw(shared, shared.isOld ? 'shareIsOld' : 'shareIsPublic') : draw('private', 'shareWarning');

export function setUpShare(current: () => Room | null): void {
  const dialog = byId<HTMLDialogElement>('share-dialog');
  let room: Room | null = null;
  let shared: Shared | null = null;
  /** Only the last work draws: the user can close the window and open it for another room. */
  let last = 0;

  const work = async (text: MessageKey, act: (room: Room) => Promise<void>, back: () => void): Promise<void> => {
    if (!room) return;
    const mine = ++last;
    byId('share-problem').replaceChildren();
    draw('busy', text);
    const problem = await act(room).then(() => null, (error: unknown) => (error instanceof StorageError ? error.reason : 'network'));
    if (mine !== last) return;
    if (problem === 'sign-in') return draw('connect', 'driveSignIn');
    back();
    if (problem) byId('share-problem').textContent = t(PROBLEMS[problem]);
  };
  const look = async (): Promise<void> => {
    let isKnown = false;
    await work('shareLooking', async (item) => {
      shared = await sharedOf(item);
      isKnown = true;
    }, () => (isKnown ? drawShared(shared) : draw('failed', 'shareNotKnown')));
  };

  byId('share').addEventListener('click', () => {
    room = current();
    if (!room) return;
    shared = null;
    const mine = ++last;
    byId('share-problem').replaceChildren();
    draw('busy', 'shareLooking');
    dialog.showModal();
    void drive.isConnected().then((connected) => {
      if (mine !== last) return;
      if (connected) void look();
      else draw('connect', 'shareConnect');
    });
  });
  byId('share-connect').addEventListener('click', () => {
    let isDone = false;
    void work('shareLooking', async () => {
      await drive.connect();
      isDone = true;
    }, () => (isDone ? void look() : draw('connect', 'shareConnect')));
  });
  byId('share-yes').addEventListener('click', () => {
    // A room that is running has grown since the window opened.
    const now = current();
    if (now && now.id === room?.id) room = now;
    void work('shareWorking', async (item) => {
      shared = await shareRoom(item);
    }, () => drawShared(shared));
  });
  byId('share-stop').addEventListener('click', () => {
    void work('shareLooking', async (item) => {
      await stopSharing(item);
      shared = null;
    }, () => (shared ? drawShared(shared) : draw('stopped', 'shareStopped')));
  });
  byId('share-copy').addEventListener('click', () => {
    byId<HTMLInputElement>('share-address').select();
    void navigator.clipboard.writeText(byId<HTMLInputElement>('share-address').value).then(() => (byId('share-copy').textContent = t('shareCopied')));
  });
}
