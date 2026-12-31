import { ROOM_LANGUAGES, roomLanguageOf, type RoomLanguage } from '../core/languages/index.ts';
import { languageTag, PAGE_LANGUAGES, pageLanguage, setPageLanguage, t } from '../shared/i18n.ts';
import { byId } from './dom.ts';

const KEY = 'language';
type Choice = RoomLanguage | 'question';

const choice = async (): Promise<Choice> => ((await chrome.storage.local.get(KEY))[KEY] as Choice | undefined) ?? 'question';

/** What Roomtalk adds is written in the language of the question, unless the user chose one. */
export async function roomLanguage(question: string): Promise<RoomLanguage> {
  const chosen = await choice();
  if (chosen !== 'question') return chosen;
  if (/[¿¡ñ]/i.test(question)) return 'es';
  const own = roomLanguageOf(languageTag());
  const { isReliable, languages } = await chrome.i18n.detectLanguage(question);
  const found = languages[0]?.language;
  // Portuguese is found without its country, which the browser knows.
  if (found && own?.split('-')[0] === found && found !== 'zh') return own;
  if (found && (isReliable || found === 'es' || found === 'en')) return roomLanguageOf(found) ?? 'en';
  // Too short to know: the language of the user. One that Roomtalk does not have gets English.
  return isReliable ? 'en' : own ?? 'en';
}

/** Each language says its own name, so that anybody finds theirs. */
const nameOf = (tag: string): string => {
  const name = new Intl.DisplayNames(tag, { type: 'language' }).of(tag) ?? tag;
  return name.charAt(0).toLocaleUpperCase(tag) + name.slice(1);
};

function fillLanguages(select: HTMLSelectElement, first: [value: string, text: string], languages: string[]): void {
  select.replaceChildren(new Option(first[1], first[0]), ...languages.map((language) => {
    const tag = language.replace('_', '-');
    const option = new Option(nameOf(tag), language);
    option.lang = tag;
    return option;
  }));
}

export function setUpLanguage(): void {
  const page = byId<HTMLSelectElement>('page-language');
  fillLanguages(page, ['auto', t('languageOfBrowser')], PAGE_LANGUAGES);
  void pageLanguage().then((chosen) => (page.value = chosen));
  page.addEventListener('change', () => void setPageLanguage(page.value).then(() => location.reload()));

  const room = byId<HTMLSelectElement>('language');
  fillLanguages(room, ['question', t('languageOfQuestion')], ROOM_LANGUAGES);
  void choice().then((chosen) => (room.value = chosen));
  room.addEventListener('change', () => void chrome.storage.local.set({ [KEY]: room.value }));
}
