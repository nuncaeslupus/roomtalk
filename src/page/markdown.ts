/** Draws the answers of the chatbots. Their text comes from outside: no HTML, no scripts, and nothing is loaded. */
import MarkdownIt from 'markdown-it';

const markdown = new MarkdownIt({ html: false, breaks: true });
// A picture would tell its site that the user is reading.
markdown.disable('image');

export function drawMarkdown(text: string): HTMLElement {
  const { body } = new DOMParser().parseFromString(markdown.render(text), 'text/html');
  for (const link of body.querySelectorAll('a')) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  const box = document.createElement('div');
  box.className = 'text';
  box.append(...body.childNodes);
  return box;
}
