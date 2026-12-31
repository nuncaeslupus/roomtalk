/** The files of a room, as they are kept in a storage. */
import { authorsOf, heading, nameOf, roomToMarkdown } from './export.ts';
import type { Room } from './room.ts';
import { titleOf } from './title.ts';

export const RECORD_FILE = 'room.json';

/** Drive accepts any name, but the user may download the folder to a disk that does not. */
const safe = (text: string): string => text.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim();

export const folderName = (room: Room): string => `${room.createdAt.slice(0, 10)} ${safe(titleOf(room.question))} (${room.id})`;

export function roomFiles(room: Room): Record<string, string> {
  const files: Record<string, string> = { 'room.md': roomToMarkdown(room) };
  for (const chat of new Set(room.steps.map((step) => step.chat))) {
    const steps = room.steps.filter((step) => step.chat === chat);
    const name = nameOf(steps[0]!.chatbot);
    const parts = steps.flatMap((step) => [
      `## Roomtalk\n\n${step.sent}`,
      ...(step.answer === null ? [] : [`## ${name}${step.authors ? ` (${authorsOf(step)})` : ''}\n\n${step.answer}`]),
    ]);
    files[`chat-${chat}.md`] = [heading(room), ...parts].join('\n\n') + '\n';
  }
  // The numbers of the tabs mean nothing outside this browser.
  files[RECORD_FILE] = JSON.stringify({ ...room, tabs: {} }, null, 2);
  return files;
}
