/** What a button that opens a menu of models says, with a space between its parts: some sites only separate them by style. */
export function wordsIn(item: Element | null): string | null {
  if (!item) return null;
  const words: string[] = [];
  const read = (node: Node): void => {
    if (node.nodeType === 3) words.push(node.textContent!.trim());
    else if (node.nodeName.toLowerCase() !== 'svg') node.childNodes.forEach(read);
  };
  read(item);
  return words.filter(Boolean).join(' ') || null;
}

/** Switches that are on or off, such as "DeepThink ✓ · Search ✗". */
export const switchesIn = (items: Iterable<Element>): string | null =>
  [...items].map((item) => `${wordsIn(item) ?? '?'} ${item.getAttribute('aria-pressed') === 'true' ? '✓' : '✗'}`).join(' · ') || null;
