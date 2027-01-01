import { sleep } from '../shared/sleep.ts';

/** Puts the text in the box in place of what it had, as typing would. */
export function typeIn(composer: HTMLElement, text: string): void {
  const doc = composer.ownerDocument;
  composer.focus();
  doc.execCommand('selectAll');
  // In a tab that nobody sees, Firefox gives the focus to the box but leaves the cursor out of it.
  const selection = doc.getSelection?.();
  if (composer.isContentEditable && selection && !composer.contains(selection.anchorNode)) selection.selectAllChildren(composer);
  doc.execCommand('insertText', false, text);
}

/** Writes in the site's box as a person would, so that the site notices the change. */
export async function writeAndSend(doc: Document, box: string, button: string, text: string): Promise<void> {
  const composer = doc.querySelector<HTMLElement>(box);
  if (!composer) return;
  typeIn(composer, text);
  for (let tries = 0; tries < 20; tries++) {
    await sleep(250);
    const send = doc.querySelector<HTMLButtonElement>(button);
    if (send && !send.disabled) return send.click();
  }
}
