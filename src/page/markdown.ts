/** Draws the answers of the chatbots. Their text comes from outside: no HTML, no scripts, and no pictures from unknown sites. */
import MarkdownIt from 'markdown-it';
import { drawFormulas } from '../core/formulas.ts';
import { tidyMarkdown } from '../core/tidy-markdown.ts';
import { CHATBOTS } from '../shared/chatbots.ts';

const markdown = drawFormulas(new MarkdownIt({ html: false, breaks: true, linkify: true }));
// Only whole addresses: "room.md" is not one.
markdown.linkify.set({ fuzzyLink: false, fuzzyEmail: false });
const PICTURE_HOSTS = new Set(CHATBOTS.flatMap(({ pictureHosts }) => pictureHosts));

/** A picture tells its site that the user is reading. The chatbot already loaded its own, so those tell nothing new; any other is a link. */
function drawPicture(picture: HTMLImageElement): void {
  const address = picture.getAttribute('src') ?? '';
  const url = URL.canParse(address) ? new URL(address) : null;
  if (url?.protocol !== 'https:') return picture.replaceWith(picture.alt);
  const link = document.createElement('a');
  link.href = address;
  if (PICTURE_HOSTS.has(url.host)) {
    const shown = document.createElement('img');
    Object.assign(shown, { referrerPolicy: 'no-referrer', loading: 'lazy', alt: picture.alt, title: picture.alt, src: address });
    link.className = 'picture';
    link.append(shown);
  } else link.append(picture.alt || url.host);
  if (picture.closest('a')) picture.replaceWith(...link.childNodes);
  else picture.replaceWith(link);
}

/** Pictures that follow each other go side by side. */
function joinPictures(body: HTMLElement): void {
  for (const part of [...body.querySelectorAll('p')]) {
    if (!part.querySelector('img') || part.textContent.trim()) continue;
    const before = part.previousElementSibling;
    if (before?.className === 'pictures') {
      before.append(...part.childNodes);
      part.remove();
    } else part.className = 'pictures';
  }
}

/** HTML that comes from our own Markdown, where nothing of the chatbots is active. */
export function drawSafe(html: string): HTMLElement {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  const box = document.createElement('div');
  box.className = 'text';
  box.append(...body.childNodes);
  return box;
}

export function drawMarkdown(text: string): HTMLElement {
  const { body } = new DOMParser().parseFromString(markdown.render(tidyMarkdown(text)), 'text/html');
  for (const picture of body.querySelectorAll('img')) drawPicture(picture);
  joinPictures(body);
  for (const link of body.querySelectorAll('a')) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  const box = document.createElement('div');
  box.className = 'text';
  box.append(...body.childNodes);
  return box;
}
