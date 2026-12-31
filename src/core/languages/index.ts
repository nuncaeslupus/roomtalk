/** What Roomtalk itself writes in a room: around the messages, in the documents and in the reports. One file for each language. */
import ca from './ca.json' with { type: 'json' };
import de from './de.json' with { type: 'json' };
import en from './en.json' with { type: 'json' };
import es from './es.json' with { type: 'json' };
import fr from './fr.json' with { type: 'json' };
import hi from './hi.json' with { type: 'json' };
import id from './id.json' with { type: 'json' };
import it from './it.json' with { type: 'json' };
import ja from './ja.json' with { type: 'json' };
import ko from './ko.json' with { type: 'json' };
import nl from './nl.json' with { type: 'json' };
import pl from './pl.json' with { type: 'json' };
import pt from './pt.json' with { type: 'json' };
import ptBR from './pt-BR.json' with { type: 'json' };
import tr from './tr.json' with { type: 'json' };
import uk from './uk.json' with { type: 'json' };
import vi from './vi.json' with { type: 'json' };
import zhCN from './zh-CN.json' with { type: 'json' };
import zhTW from './zh-TW.json' with { type: 'json' };

export const ROOM_TEXTS = {
  ca, de, en, es, fr, hi, id, it, ja, ko, nl, pl, pt, 'pt-BR': ptBR, tr, uk, vi, 'zh-CN': zhCN, 'zh-TW': zhTW,
} satisfies Record<string, typeof en>;

export type RoomLanguage = keyof typeof ROOM_TEXTS;
export const ROOM_LANGUAGES = Object.keys(ROOM_TEXTS) as RoomLanguage[];

/** The language that Roomtalk has for a language of the browser or of a text, such as `pt-PT` or `zh-Hant`. */
export function roomLanguageOf(tag: string): RoomLanguage | undefined {
  const [language = '', ...rest] = tag.replaceAll('_', '-').split('-');
  if (language === 'zh') return /hant|tw|hk|mo/i.test(rest.join('-')) ? 'zh-TW' : 'zh-CN';
  return ROOM_LANGUAGES.find((known) => known.toLowerCase() === tag.replaceAll('_', '-').toLowerCase()) ?? ROOM_LANGUAGES.find((known) => known === language);
}

/** Puts the values in the places of a text, such as `{topic}`. What a value says is never read as a place. */
export const fill = (text: string, values: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (place, name: string) => String(values[name] ?? place));
