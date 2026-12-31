/** The files that the user can download from a room, one for each format. */
import { roomToMarkdown } from './export.ts';
import { arsenalName, arsenalOf } from './research/arsenal.ts';
import { knownOf } from './research/checks.ts';
import { REPORT_STYLE } from './research/framework.ts';
import { reportOf } from './research/report.ts';
import { documentOf, sourceName, sourceOf } from './research/source.ts';
import type { Room } from './room.ts';
import { safeMarkdown } from './safe-markdown.ts';
import { tidyMarkdown } from './tidy-markdown.ts';
import { titleOf } from './title.ts';

export type Format = 'md' | 'html' | 'pdf' | 'json' | 'arsenal' | 'buddy';

/** The first one is what a new user gets. */
export const formatsOf = (room: Pick<Room, 'tool'>): Format[] =>
  room.tool === 'research' ? ['html', 'pdf', 'md', 'json', 'arsenal', 'buddy'] : ['md', 'html', 'pdf', 'json'];

export interface Download {
  name: string;
  text: string;
}

/** For a PDF it is the page to print. */
export function downloadOf(room: Room, format: Format): Download {
  if (format === 'json') return { name: `roomtalk-${room.id}.json`, text: JSON.stringify(room, null, 2) };
  const isPage = format === 'html' || format === 'pdf';
  if (room.tool !== 'research') return isPage ? { name: `roomtalk-${room.id}.html`, text: pageOf(room) } : { name: `roomtalk-${room.id}.md`, text: roomToMarkdown(room) };
  const known = knownOf(room);
  const source = sourceOf(known, room.language);
  if (format === 'buddy') return { name: sourceName(known), text: source };
  if (format === 'arsenal') return { name: arsenalName(known), text: arsenalOf(known, source) };
  const name = sourceName(known).replace(/-source\.md$/, '');
  return isPage ? { name: `${name}.html`, text: reportOf(known, source, room.language) } : { name: `${name}.md`, text: documentOf(source) };
}

/** A room in one page, with the look of the report of a research. */
function pageOf(room: Room): string {
  const markdown = safeMarkdown();
  return `<!DOCTYPE html>
<html lang="${room.language}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
<title>${markdown.utils.escapeHtml(room.title || titleOf(room.question))}</title>
<style>
${REPORT_STYLE}
</style>
</head>
<body>
<div class="content">
${markdown.render(tidyMarkdown(roomToMarkdown(room)))}</div>
</body>
</html>
`;
}
