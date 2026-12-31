/** The balloon with the letter of an answer. The judge only knew the letter; its color and its name tell the reader whose it is. */
import { answerLetters } from '../core/answer-names.ts';
import { LETTERS } from '../core/export.ts';
import { CHATBOTS, type ChatbotId } from '../shared/chatbots.ts';
import { byId, element } from './dom.ts';

export function letterBubble(letter: string, id: ChatbotId): HTMLElement {
  const { name, color } = CHATBOTS.find((item) => item.id === id)!;
  // The letter is text, so it is there when the user copies the answer.
  const made = element('span', 'letter', letter, element('span', 'unseen', ` (${name})`));
  made.style.setProperty('--of', color);
  made.dataset.tip = name;
  return made;
}

/** Who wrote each answer, one on each line. */
export const authorList = (authors: ChatbotId[]): HTMLElement =>
  element('ul', 'authors', ...authors.map((id, index) => element('li', '', letterBubble(LETTERS[index]!, id), element('span', '', CHATBOTS.find((item) => item.id === id)!.name))));

/** Changes "Answer C" in what a judge wrote into "Answer" and the balloon of its author. */
export function nameAnswers(box: HTMLElement, authors: ChatbotId[]): HTMLElement {
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const node of texts) {
    const parent = node.parentElement!;
    if (parent.closest('code, pre, a')) continue;
    const isAlone = parent.matches('strong, b, h1, h2, h3, h4, h5, h6, th, td') && parent.childNodes.length === 1;
    const text = node.data;
    const parts: (Node | string)[] = [];
    let from = 0;
    for (const place of answerLetters(text, authors.length, isAlone)) {
      // The word and its balloon stay on the same line.
      parts.push(text.slice(from, place).replace(/ $/, '\u00a0'), letterBubble(text[place]!, authors[LETTERS.indexOf(text[place]!)]!));
      from = place + 1;
    }
    if (parts.length) node.replaceWith(...parts, text.slice(from));
  }
  return box;
}

/** The name shows at once, and over everything: a table would cut it. */
export function setUpTips(): void {
  const tip = byId('tip');
  document.addEventListener('pointerover', ({ target }) => {
    const over = (target as Element).closest<HTMLElement>('[data-tip]');
    if (!over) return void (tip.hidden = true);
    tip.textContent = over.dataset.tip!;
    tip.hidden = false;
    const { left, top, width } = over.getBoundingClientRect();
    Object.assign(tip.style, { left: `${left + width / 2}px`, top: `${top - 6}px` });
  });
  document.addEventListener('scroll', () => (tip.hidden = true), { capture: true, passive: true });
}
