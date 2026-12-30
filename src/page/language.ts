import type { RoomLanguage } from '../core/code.ts';
import { byId } from './dom.ts';

const KEY = 'language';

/** The language of the browser, unless the user chose another. */
export async function roomLanguage(): Promise<RoomLanguage> {
  const chosen = (await chrome.storage.local.get(KEY))[KEY] as RoomLanguage | undefined;
  return chosen ?? (chrome.i18n.getUILanguage().startsWith('es') ? 'es' : 'en');
}

export function setUpLanguage(): void {
  const select = byId<HTMLSelectElement>('language');
  const names = new Intl.DisplayNames(chrome.i18n.getUILanguage(), { type: 'language' });
  for (const option of select.options) option.textContent = names.of(option.value) ?? option.value;
  void roomLanguage().then((language) => (select.value = language));
  select.addEventListener('change', () => void chrome.storage.local.set({ [KEY]: select.value }));
}
