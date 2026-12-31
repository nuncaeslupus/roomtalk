/** The files of a room, as they are kept in a storage. */
import { authorsOf, heading, nameOf, roomToMarkdown } from './export.ts';
import { knownOf } from './research/checks.ts';
import { reportOf } from './research/report.ts';
import { startedTopics } from './research/research.ts';
import { sourceOf } from './research/source.ts';
import { readable } from './research/sections.ts';
import type { Room } from './room.ts';
import { roomTitle } from './title.ts';

export const RECORD_FILE = 'room.json';

/** Drive accepts any name, but the user may download the folder to a disk that does not. */
const safe = (text: string): string => text.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim();

export const folderName = (room: Room): string => `${room.createdAt.slice(0, 10)} ${safe(roomTitle(room))} (${room.id})`;

/** The source of the document, its report as a web page, and one file for each topic with the brief and what everyone answered. */
function researchFiles(room: Room): Record<string, string> {
  const known = knownOf(room);
  const source = sourceOf(known, room.language);
  const files: Record<string, string> = { 'research-source.md': source, 'report.html': reportOf(known, source, room.language) };
  const { queue, findings } = known;
  for (const { id, steps } of startedTopics(room)) {
    const topic = [...findings, ...queue].find((item) => item.id === id);
    const parts = steps.filter((step) => step.answer !== null).map((step) => `## ${nameOf(step.chatbot)}\n\n${readable(step.answer!)}`);
    files[`${id}.md`] = [`# ${id}: ${topic?.topic ?? ''}\n\n${topic?.question ?? ''}`, ...parts].join('\n\n') + '\n';
  }
  return { ...files, [RECORD_FILE]: recordOf(room) };
}

/** The numbers of the tabs mean nothing outside this browser. */
const recordOf = (room: Room): string => JSON.stringify({ ...room, tabs: {} }, null, 2);

export function roomFiles(room: Room): Record<string, string> {
  if (room.tool === 'research') return researchFiles(room);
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
  files[RECORD_FILE] = recordOf(room);
  return files;
}
