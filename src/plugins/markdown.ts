import TurndownService from 'turndown';
import { strikethrough, tables } from 'turndown-plugin-gfm';

/** Turns the content of an answer into Markdown. `prepare` cleans a copy, never the page itself. */
export function toMarkdown(content: Element, prepare: (copy: HTMLElement) => void): string {
  const copy = content.cloneNode(true) as HTMLElement;
  prepare(copy);
  for (const math of copy.querySelectorAll('math')) {
    const formula = math.querySelector('annotation')?.textContent;
    if (formula) (math.closest('.katex') ?? math).replaceWith(`$${formula}$`);
  }
  for (const extra of copy.querySelectorAll('button, svg, style, script, [hidden], [aria-hidden="true"]')) extra.remove();
  // A paragraph inside a cell would break the row of the table.
  for (const cell of copy.querySelectorAll('th, td')) cell.textContent = cell.textContent!.trim().replace(/\s+/g, ' ');

  const service = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', hr: '---' });
  service.use([tables, strikethrough]);
  return service.turndown(copy).trim();
}

/** Replaces a site's own code box with plain `pre` and `code`, which Markdown understands. */
export function plainCode(box: Element, code: string, language: string): void {
  const document = box.ownerDocument;
  const pre = document.createElement('pre');
  const inner = document.createElement('code');
  if (language) inner.className = `language-${language.toLowerCase()}`;
  inner.append(`${code.replace(/\n$/, '')}\n`);
  pre.append(inner);
  box.replaceWith(pre);
}
