import type { ToolId } from '../core/room.ts';
import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';

export const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** The balloon of a chatbot, in its color. */
export function bubble(id: ChatbotId): SVGSVGElement {
  const svg = shape('bubble', 'bubble');
  svg.style.color = CHATBOTS.find((item) => item.id === id)!.color;
  return svg;
}

export const toolIcon = (tool: ToolId): SVGSVGElement => shape(`tool-${tool}`, 'icon');

export const fileIcon = (name: string): SVGSVGElement => shape(`file-${name}`, 'icon');

export const awayIcon = (): SVGSVGElement => shape('away', 'icon');

/** One of the drawings at the start of the page. */
function shape(id: string, className: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(document.createElementNS('http://www.w3.org/2000/svg', 'use'));
  svg.firstElementChild!.setAttribute('href', `#${id}`);
  return svg;
}

/** Three dots that move while somebody works. */
export const typing = (): HTMLElement => element('span', 'typing', element('i'), element('i'), element('i'));

const drawn = new WeakMap<HTMLElement, string>();

/** Draws again only what changed, so the reader keeps the place, the selection and the focus. */
export function redraw(box: HTMLElement, content: unknown, draw: () => Node[]): void {
  const key = JSON.stringify(content);
  if (drawn.get(box) === key) return;
  drawn.set(box, key);
  box.replaceChildren(...draw());
}

/** Points a link to a file made here. A plain link needs no permission to download. */
export function offerFile(id: string, name: string, text: string): void {
  const link = byId<HTMLAnchorElement>(id);
  if (link.href) URL.revokeObjectURL(link.href);
  link.href = addressOf(name, text);
  link.download = name;
}

/** The same, for a file that is made only when the user asks for it. */
export function saveFile(name: string, text: string): void {
  const link = document.createElement('a');
  link.href = addressOf(name, text);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

const addressOf = (name: string, text: string): string =>
  URL.createObjectURL(new Blob([text], { type: name.endsWith('.md') ? 'text/markdown' : name.endsWith('.html') ? 'text/html' : 'application/json' }));

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K, className = '', ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (className) made.className = className;
  made.append(...children);
  return made;
}
