import type { RoomLanguage } from '../core/code.ts';
import { t } from '../shared/i18n.ts';
import { byId } from './dom.ts';

const KEY = 'language';
type Choice = RoomLanguage | 'question';

const choice = async (): Promise<Choice> => ((await chrome.storage.local.get(KEY))[KEY] as Choice | undefined) ?? 'question';

/** What Roomtalk adds is written in the language of the question, unless the user chose one. */
export async function roomLanguage(question: string): Promise<RoomLanguage> {
  const chosen = await choice();
  if (chosen !== 'question') return chosen;
  if (/[¿¡ñ]/i.test(question)) return 'es';
  const { isReliable, languages } = await chrome.i18n.detectLanguage(question);
  const [first] = languages;
  if (first?.language === 'es' || first?.language === 'en') return first.language;
  // A question in a third language gets English; one too short to know, the language of the browser.
  if (isReliable) return 'en';
  return chrome.i18n.getUILanguage().startsWith('es') ? 'es' : 'en';
}

export function setUpLanguage(): void {
  const select = byId<HTMLSelectElement>('language');
  const names = new Intl.DisplayNames(chrome.i18n.getUILanguage(), { type: 'language' });
  for (const option of select.options) option.textContent = option.value === 'question' ? t('languageOfQuestion') : names.of(option.value) ?? option.value;
  void choice().then((chosen) => (select.value = chosen));
  select.addEventListener('change', () => void chrome.storage.local.set({ [KEY]: select.value }));
}
