/** Cards whose title opens and closes them, as in a mail. */
import { t } from '../shared/i18n.ts';
import { byId, element } from './dom.ts';

/** Which cards are folded, while this page is open. */
const folded = new Set<string>();
/** Cards that start folded, and were already drawn. */
const drawnOnce = new Set<string>();

export function fold(card: HTMLElement, isFolded: boolean): void {
  const arrow = card.querySelector<HTMLElement>('.fold');
  if (!arrow) return;
  if (isFolded) folded.add(card.dataset.step!);
  else folded.delete(card.dataset.step!);
  card.classList.toggle('folded', isFolded);
  arrow.setAttribute('aria-expanded', String(!isFolded));
  arrow.setAttribute('aria-label', arrow.title = t(isFolded ? 'unfoldAnswer' : 'foldAnswer'));
  showFoldAll();
}

/** `startsFolded`: until the user opens it. */
export function makeFoldable(card: HTMLElement, title: HTMLElement, key: string, startsFolded: boolean): void {
  card.dataset.step = key;
  if (startsFolded && !drawnOnce.has(key)) folded.add(key);
  if (startsFolded) drawnOnce.add(key);
  title.append(element('button', 'fold'));
  title.addEventListener('click', ({ target }) => {
    const button = (target as Element).closest('a, button');
    if (!button || button.matches('.fold')) fold(card, !folded.has(key));
  });
  fold(card, folded.has(key));
}

const cards = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#steps .answer:has(.fold)')];

/** With several answers, one button folds or unfolds all of them. */
export function showFoldAll(): void {
  byId('fold-all').hidden = cards().length < 3 || byId('steps').className === 'research';
  byId('fold-all').textContent = t(cards().every((card) => card.matches('.folded')) ? 'unfoldAll' : 'foldAll');
}

export function foldAll(): void {
  const isFolded = !cards().every((card) => card.matches('.folded'));
  for (const card of cards()) fold(card, isFolded);
}

/** What happens with a step, in its title: it is seen when the card is folded too. */
export const stateLine = (state: string, text: string): HTMLElement => element('span', `step-state is-${state}`, element('i', 'mark'), text);
