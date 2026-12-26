const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Writes in the site's box as a person would, so that the site notices the change. */
export async function writeAndSend(doc: Document, box: string, button: string, text: string): Promise<void> {
  const composer = doc.querySelector<HTMLElement>(box);
  if (!composer) return;
  composer.focus();
  doc.execCommand('selectAll');
  doc.execCommand('insertText', false, text);
  for (let tries = 0; tries < 20; tries++) {
    await sleep(250);
    const send = doc.querySelector<HTMLButtonElement>(button);
    if (send && !send.disabled) return send.click();
  }
}
