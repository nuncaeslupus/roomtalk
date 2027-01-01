import type en from '../_locales/en/messages.json';

export type MessageKey = keyof typeof en;

const KEY = 'pageLanguage';
/** The languages of the texts of Roomtalk, as Chrome names their folders. Its store does not take one that is only `pt`. */
export const PAGE_LANGUAGES = ['ca', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'nl', 'pl', 'pt_BR', 'pt_PT', 'tr', 'uk', 'vi', 'zh_CN', 'zh_TW'];

type Texts = Record<string, { message: string; placeholders?: Record<string, { content: string }> }>;
/** Only when the user chose a language that is not the one of the browser. */
let chosen: { language: string; texts: Texts } | null = null;

/** The language that the user chose for Roomtalk, or `auto`. */
export async function pageLanguage(): Promise<string> {
  const language = ((await chrome.storage.local.get(KEY))[KEY] as string | undefined) ?? 'auto';
  // The name that it had at first.
  return language === 'pt' ? 'pt_PT' : language;
}
export const setPageLanguage = (language: string): Promise<void> => chrome.storage.local.set({ [KEY]: language });

/** Chrome only knows its own language, so the texts of another one are read from their file. Before anything is written in the page. */
export async function loadPageLanguage(): Promise<void> {
  const language = await pageLanguage();
  if (!PAGE_LANGUAGES.includes(language)) return;
  const response = await fetch(chrome.runtime.getURL(`_locales/${language}/messages.json`));
  chosen = { language: language.replace('_', '-'), texts: (await response.json()) as Texts };
}

/** For dates, numbers and lists. */
export const languageTag = (): string => chosen?.language ?? chrome.i18n.getUILanguage();

export function t(key: MessageKey, ...values: string[]): string {
  const text = chosen?.texts[key];
  if (!text) return chrome.i18n.getMessage(key, values);
  // In one pass: what a value says is never read as a place.
  return text.message.replace(/\$(?:(\d)|(\w+)\$)/g, (place, number?: string, name?: string) => {
    const index = number ?? /\d/.exec(text.placeholders?.[name!.toLowerCase()]?.content ?? '')?.[0];
    return index ? values[Number(index) - 1] ?? '' : place;
  });
}

/** Fills every element that names its text with `data-i18n`, or its label with `data-i18n-label`. */
export function translatePage(doc: Document): void {
  doc.documentElement.lang = languageTag();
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
