/** Runs inside the chatbot's page. It is asked one thing at a time by the extension page. */
import { typeIn } from '../plugins/write.ts';
import { maskAddress, maskElement } from './mask.ts';
import { KNOWN_WORDS } from './question.ts';

export type ProbeRequest = { probe: 'ping' } | { probe: 'look' } | { probe: 'copy' } | { probe: 'type'; text: string } | { probe: 'send' };

export interface Look {
  textLength: number;
  codes: number;
  busyParts: number;
  stopButtons: number;
  composerEmpty: boolean | null;
  visible: boolean;
  address: string;
}

/** Educated guesses; the check exists to replace them with what the pages really have. */
export const GUESSES = {
  composer: ['[data-composer-markdown][contenteditable="true"]', '#prompt-textarea', 'rich-textarea [contenteditable="true"]', 'main [contenteditable="true"]', '[contenteditable="true"]', 'main textarea', 'textarea'],
  send: ['button[data-testid="send-button"]', 'button[data-composer-primary-action][type="submit"]', '.send-button.submit button', 'button.send-button', 'button[aria-label*="send" i]', 'button[aria-label*="enviar" i]', 'form button[type="submit"]'],
  stop: ['[data-testid="stop-button"]', 'button.stop', 'button[aria-label*="stop" i]', 'button[aria-label*="detener" i]'],
} as const;

function findFirst(doc: Document, selectors: readonly string[]): { element: HTMLElement; selector: string } | null {
  for (const selector of selectors) {
    const element = [...doc.querySelectorAll<HTMLElement>(selector)].find((item) => item.getClientRects().length > 0);
    if (element) return { element, selector };
  }
  return null;
}

const composerText = (element: HTMLElement): string =>
  element instanceof HTMLTextAreaElement ? element.value : (element.textContent ?? '');

export function look(doc: Document): Look {
  const text = (doc.querySelector('main') ?? doc.body).textContent ?? '';
  const composer = findFirst(doc, GUESSES.composer);
  return {
    textLength: text.length,
    codes: text.match(/RT-test-1-done/g)?.length ?? 0,
    busyParts: doc.querySelectorAll('[aria-busy="true"]').length,
    stopButtons: doc.querySelectorAll(GUESSES.stop.join()).length,
    composerEmpty: composer && composerText(composer.element).trim() === '',
    visible: !doc.hidden,
    address: maskAddress(doc.location.href),
  };
}

export function typeText(doc: Document, text: string): string | null {
  const found = findFirst(doc, GUESSES.composer);
  if (!found) return null;
  typeIn(found.element, text);
  return composerText(found.element).includes(text.slice(0, 20)) ? found.selector : null;
}

export function pressSend(doc: Document): string | null {
  const found = findFirst(doc, GUESSES.send);
  if (!found || (found.element as HTMLButtonElement).disabled) return null;
  found.element.click();
  return found.selector;
}

export function answerProbe(doc: Document, request: ProbeRequest): unknown {
  switch (request.probe) {
    case 'ping':
      return true;
    case 'look':
      return look(doc);
    case 'copy':
      return maskElement(doc.body, KNOWN_WORDS);
    case 'type':
      return typeText(doc, request.text);
    case 'send':
      return pressSend(doc);
  }
}
