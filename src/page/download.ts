/** The download menu of a room: each format says what it is good for, and one click saves it. */
import { downloadOf, formatsOf, type Format } from '../core/downloads.ts';
import type { Room } from '../core/room.ts';
import { t, type MessageKey } from '../shared/i18n.ts';
import { byId, element, fileIcon, redraw, saveFile } from './dom.ts';

/** The name of a tool is a link to it. */
const ABOUT: Record<Format, { kind: string; name: MessageKey; text: MessageKey; tool?: string; address?: string }> = {
  md: { kind: 'MD', name: 'fileMd', text: 'fileMdAbout', tool: 'Nacho Viewer', address: 'https://nuncaeslupus.github.io/nacho-viewer/' },
  html: { kind: 'HTML', name: 'fileHtml', text: 'fileHtmlAbout' },
  pdf: { kind: 'PDF', name: 'filePdf', text: 'filePdfAbout' },
  json: { kind: 'JSON', name: 'fileJson', text: 'fileJsonAbout' },
  arsenal: { kind: 'MD', name: 'fileArsenal', text: 'fileArsenalAbout', tool: 'claude-arsenal', address: 'https://github.com/nuncaeslupus/claude-arsenal' },
  buddy: { kind: 'MD', name: 'fileBuddy', text: 'fileBuddyAbout', tool: 'research-buddy', address: 'https://github.com/nuncaeslupus/research-buddy' },
};

function about(format: Format): (Node | string)[] {
  const { text, tool, address } = ABOUT[format];
  if (!tool || !address) return [t(text)];
  const link = element('a', '', tool);
  Object.assign(link, { href: address, target: '_blank', rel: 'noopener noreferrer' });
  const [before, after] = t(text, '\n').split('\n');
  return [before!, link, after!];
}

function drawFormat(format: Format): HTMLElement {
  const button = element('button', '', t(ABOUT[format].name));
  button.dataset.format = format;
  const text = element('p', '', ...about(format));
  text.id = `about-${format}`;
  button.setAttribute('aria-describedby', text.id);
  return element('div', 'format', element('span', 'kind', fileIcon(format), ABOUT[format].kind), button, text);
}

export function drawDownload(room: Room, isReady: boolean): void {
  byId('file').hidden = !isReady;
  const formats = formatsOf(room);
  if (isReady) redraw(byId('formats'), formats, () => formats.map(drawFormat));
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
  byId('formats').addEventListener('click', ({ target }) => {
    const format = (target as Element).closest<HTMLElement>('[data-format]')?.dataset.format as Format | undefined;
    const room = current();
    if (!room || !format) return;
    const { name, text } = downloadOf(room, format);
    if (format === 'pdf') printPage(name.replace(/\.html$/, ''), text);
    else saveFile(name, text);
  });
}
