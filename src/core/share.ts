/** A conversation that others can read with a link: a document in the storage of the user, open to anyone who has its address. */
import { drive } from '../storage/drive/index.ts';
import { StorageError } from '../storage/types.ts';
import { roomToMarkdown } from './export.ts';
import { knownOf } from './research/checks.ts';
import { reportParts } from './research/report.ts';
import { sourceOf } from './research/source.ts';
import { isAnswered, type Room } from './room.ts';
import { safeMarkdown } from './safe-markdown.ts';
import { savedFolder } from './saver.ts';
import { tidyMarkdown } from './tidy-markdown.ts';
import { roomTitle } from './title.ts';

export interface Shared {
  address: string;
  /** The room has answers that the document does not. */
  isOld: boolean;
}

const addressOf = (id: string): string => `https://docs.google.com/document/d/${id}/view`;
const answersOf = (room: Room): number => room.steps.filter(isAnswered).length;

/** What the storage turns into a document. It has the answers and not what Roomtalk wrote to the chatbots. */
export function sharedPage(room: Room): string {
  const markdown = safeMarkdown('letters');
  const { escapeHtml } = markdown.utils;
  let body: string;
  if (room.tool === 'research') {
    const known = knownOf(room);
    const parts = reportParts(known, sourceOf(known, room.language), room.language, 'letters');
    body = `<h1>${escapeHtml(roomTitle(room))}</h1>${parts.map((part) => `<h2>${part.title}</h2>${part.body}`).join('')}`;
  } else body = markdown.render(tidyMarkdown(roomToMarkdown(room)));
  return `<html lang="${room.language}"><head><meta charset="utf-8"></head><body>${body.replaceAll('<table>', '<table border="1">')}</body></html>`;
}

/** Null when nobody else can read the room. */
export async function sharedOf(room: Room): Promise<Shared | null> {
  const document = await drive.shared(room.id);
  return document?.isPublic ? { address: addressOf(document.id), isOld: document.answers !== answersOf(room) } : null;
}

/** Makes the conversation public, or writes it again under the link that it has. Only after the user said yes. */
export async function shareRoom(room: Room): Promise<Shared> {
  const before = await drive.shared(room.id);
  const folder = (await savedFolder(room.id)) ?? (await drive.place());
  if (!folder) throw new StorageError('sign-in');
  const id = await drive.saveDocument({
    id: before?.id ?? null, folder, name: roomTitle(room), html: sharedPage(room), marks: { sharedRoom: room.id, answers: String(answersOf(room)) },
  });
  if (!before?.isPublic || id !== before.id) await drive.share(id);
  return { address: addressOf(id), isOld: false };
}

export const stopSharing = async (room: Room): Promise<void> => void (await drive.unshare(room.id));
