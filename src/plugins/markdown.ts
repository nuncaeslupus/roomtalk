import TurndownService from 'turndown';
import { strikethrough, tables } from 'turndown-plugin-gfm';
import { withoutBars } from '../shared/bars.ts';

/** What each part of a page said the last time. */
const known = new WeakMap<Element, { html: string; markdown: string }>();

/**
 * Turns the content of an answer into Markdown. `prepare` cleans a copy, never the page itself.
 * Roomtalk reads a page several times each second while it waits, so what did not change is not worked out again.
 */
export function toMarkdown(content: Element, prepare: (copy: HTMLElement) => void): string {
  const html = content.innerHTML;
  const before = known.get(content);
  if (before?.html === html) return before.markdown;
  const markdown = convert(content, prepare);
  known.set(content, { html, markdown });
  return markdown;
}

function convert(content: Element, prepare: (copy: HTMLElement) => void): string {
  const copy = content.cloneNode(true) as HTMLElement;
  prepare(copy);
  for (const math of copy.querySelectorAll('math')) {
    const formula = math.querySelector('annotation')?.textContent;
    const isDisplay = math.getAttribute('display') === 'block' || math.closest('.katex-display') !== null;
    if (formula) plainFormula(math.closest('.katex') ?? math, formula, isDisplay);
  }
  for (const extra of copy.querySelectorAll('button, svg, style, script, [hidden], [aria-hidden="true"]')) extra.remove();
  // A paragraph inside a cell would break the row of the table.
  for (const cell of copy.querySelectorAll('th, td')) flatten(cell);

  keepLineBreaks(copy);

  const service = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', hr: '---' });
  service.addRule('compactItem', {
    filter: 'li',
    replacement: (content, item) => {
      const list = item.parentElement!;
      const first = Number(list.getAttribute('start') ?? 1);
      const mark = list.localName === 'ol' ? `${first + [...list.children].indexOf(item as Element)}. ` : '- ';
      const text = content.trim().replace(/\n(?=[^\n])/g, `\n${' '.repeat(mark.length)}`);
      return `${mark}${text}${item.nextElementSibling ? '\n' : ''}`;
    },
  });
  service.addRule('formula', {
    filter: (node) => node.hasAttribute('data-formula'),
    // As it is: the marks that Markdown puts before a sign would break it.
    replacement: (_, node) => {
      const mark = (node as Element).getAttribute('data-formula')!;
      return `${mark}${node.textContent}${mark}`;
    },
  });
  service.use([tables, strikethrough]);
  return service.turndown(copy).trim();
}

/** Replaces a site's own drawing of a formula with its source, which Markdown gets as it is. */
export function plainFormula(box: Element, tex: string, isDisplay: boolean): void {
  const source = box.ownerDocument.createElement('span');
  source.setAttribute('data-formula', isDisplay ? '$$' : '$');
  source.textContent = tex.trim().replace(/\s+/g, ' ');
  box.replaceWith(source);
}

function flatten(cell: Element): void {
  const formulas = [...cell.querySelectorAll('[data-formula]')];
  // A bar would end the cell.
  const sources = formulas.map((formula) => withoutBars(formula.textContent!));
  const place = '\uE000';
  for (const formula of formulas) formula.textContent = place;
  const texts = cell.textContent!.trim().replace(/\s+/g, ' ').split(place);
  formulas.forEach((formula, index) => (formula.textContent = sources[index]!));
  cell.replaceChildren(...texts.flatMap((text, index) => (index ? [formulas[index - 1]!, text] : [text])));
}

/** Sites can show a plain new line of the page as a line break, and HTML would turn it into a space. */
function keepLineBreaks(copy: HTMLElement): void {
  const document = copy.ownerDocument;
  for (const block of copy.querySelectorAll('p')) {
    const walker = document.createTreeWalker(block, 4 /* text */);
    const texts: Text[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    for (const text of texts) {
      if (!text.data.includes('\n') || text.parentElement!.closest('code')) continue;
      const lines = text.data.split('\n');
      if (text === block.firstChild) while (lines.length > 1 && !lines[0]!.trim()) lines.shift();
      if (text === block.lastChild) while (lines.length > 1 && !lines.at(-1)!.trim()) lines.pop();
      text.replaceWith(...lines.flatMap((line, index) => (index ? [document.createElement('br'), line] : [line])));
    }
  }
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
