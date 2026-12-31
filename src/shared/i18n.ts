import type en from '../_locales/en/messages.json';

export type MessageKey = keyof typeof en;

export function t(key: MessageKey, ...values: string[]): string {
  return chrome.i18n.getMessage(key, values);
}

/** Fills every element that names its text with `data-i18n`, or its label with `data-i18n-label`. */
export function translatePage(doc: Document): void {
  doc.documentElement.lang = chrome.i18n.getUILanguage();
  for (const element of doc.querySelectorAll<HTMLElement>('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n as MessageKey);
  }
  for (const element of doc.querySelectorAll<HTMLElement>('[data-i18n-label]')) {
    const text = t(element.dataset.i18nLabel as MessageKey);
    element.setAttribute('aria-label', text);
    if (element.matches('input, textarea')) element.setAttribute('placeholder', text);
    if (element.matches('summary')) element.title = text;
  }
}
