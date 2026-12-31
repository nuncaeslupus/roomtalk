/** The download button of a room, and the select box that changes its format. */
import { downloadOf, formatsOf, type Format } from '../core/downloads.ts';
import type { Room } from '../core/room.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { byId, element, redraw, saveFile } from './dom.ts';

/** What each format is good for. The name of a tool is a link to it. */
const ABOUT: Record<Format, { text: MessageKey; tool?: string; address?: string }> = {
  md: { text: 'fileMdAbout', tool: 'Nacho Viewer', address: 'https://nuncaeslupus.github.io/nacho-viewer/' },
  html: { text: 'fileHtmlAbout' },
  pdf: { text: 'filePdfAbout' },
  json: { text: 'fileJsonAbout' },
  arsenal: { text: 'fileArsenalAbout', tool: 'claude-arsenal', address: 'https://github.com/nuncaeslupus/claude-arsenal' },
  buddy: { text: 'fileBuddyAbout', tool: 'research-buddy', address: 'https://github.com/nuncaeslupus/research-buddy' },
};

const labelOf = (format: Format): string => {
  const { tool } = ABOUT[format];
  return tool && format !== 'md' ? t('downloadFor', tool) : t('downloadAs', format.toUpperCase());
};

const keyOf = (room: Room): string => (room.tool === 'research' ? 'format-research' : 'format-room');

/** The last format that the user chose for this kind of room. */
function chosenFor(room: Room): Format {
  const formats = formatsOf(room);
  return formats.find((format) => format === localStorage.getItem(keyOf(room))) ?? formats[0]!;
}

export function drawDownload(room: Room, isReady: boolean): void {
  byId('download').hidden = byId('file-about').hidden = !isReady;
  if (!isReady) return;
  const formats = formatsOf(room);
  const chosen = chosenFor(room);
  const select = byId<HTMLSelectElement>('file-format');
  redraw(select, formats, () => formats.map((format) => new Option(labelOf(format), format)));
  select.value = chosen;
  byId('file-text').textContent = labelOf(chosen);
  redraw(byId('file-about'), chosen, () => {
    const { text, tool, address } = ABOUT[chosen];
    if (!tool || !address) return [new Text(t(text))];
    const link = element('a', '', tool);
    Object.assign(link, { href: address, target: '_blank', rel: 'noopener noreferrer' });
    const [before, after] = t(text, '\n').split('\n');
    return [new Text(before), link, new Text(after)];
  });
}

/** The print window of the browser makes the PDF: it needs no permission and no library. */
function printPage(name: string, html: string): void {
  document.getElementById('print')?.remove();
  const frame = element('iframe', 'unseen');
  frame.id = 'print';
  // No scripts: the page is only paper here.
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.addEventListener('load', () => {
    // The browser proposes the title of this page as the name of the file.
    const { title } = document;
    document.title = name;
    // The print window reads it later, so it stays until that is closed.
    frame.contentWindow!.addEventListener('afterprint', () => (document.title = title), { once: true });
    frame.contentWindow!.print();
  }, { once: true });
  frame.srcdoc = html;
  document.body.append(frame);
}

export function setUpDownload(current: () => Room | null): void {
  byId('file-format').addEventListener('change', () => {
    const room = current();
    if (!room) return;
    localStorage.setItem(keyOf(room), byId<HTMLSelectElement>('file-format').value);
    drawDownload(room, true);
  });
  byId('file-text').addEventListener('click', () => {
    const room = current();
    if (!room) return;
    const format = chosenFor(room);
    const { name, text } = downloadOf(room, format);
    if (format === 'pdf') printPage(name.replace(/\.html$/, ''), text);
    else saveFile(name, text);
  });
}
