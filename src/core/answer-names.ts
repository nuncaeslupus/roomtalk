/** Finds where a judge names an answer by its letter, so the page can say whose it is. A capital letter on its own is an answer, except where it is part of a name ("vitamin C"), or a word at the start of a sentence ("A" in English, "E" in Italian). */

const LATIN = '\\p{Script=Latin}\\p{Script=Cyrillic}';
const JOINS = '(?:,? (?:and|or|y|e|o|u|i|et|ou|und|oder|en|of|dan|atau|ve|veya|oraz|lub|і|й|та|або|và|hoặc|और|या) | ?[和与與或と、및] ?|[와과] |, | ?[/&+–-] ?)';
/** What Turkish and English put after a letter. Not "C'est" or "D'abord". */
const ENDINGS = `['’](?:s|n[ıi]n|y[aeıi]|y?l[ae]|d[ae](?:n|ki)?|d[ıi]r)(?![${LATIN}])`;
// Not the start of a word, of "C++", of "C-section" or of "B.Sc".
const BEFORE = `(?<![${LATIN}\\p{N}°º_@#\\\\/]|[${LATIN}\\p{N}]-)`;
const AFTER = `(?:(?=${ENDINGS})|(?![${LATIN}\\p{N}#_@]|\\+(?! )|[-/.'’][${LATIN}\\p{N}]))`;
const listOf = (letter: string): string => `${letter}(?:${JOINS}${letter})*`;

/** These words, also with a capital letter. */
const words = (list: string): string =>
  list.trim().split(/\s*\|\s*/).map((word) => word.replace(/^\p{Ll}/u, (first) => `[${first.toUpperCase()}${first}]`)).join('|');

/** Words for an answer: the letter after them is always one. */
const LEADS = words(`answers?|responses?|positions?|options?|respuestas?|posici[oó]n(?:es|s)?|posició|postures?|posturas?|opci[oó]n(?:es|s)?|opció|réponses?|antwort(?:en)?|standpunkt|risposta|risposte|posizion[ei]|
  respost[ae]s?|posiç(?:ão|ões)|antwoord(?:en)?|standpunt(?:en)?|odpowied(?:ź|zi)|stanowisk\\p{L}*|відповід\\p{L}*|позиці\\p{L}*|jawaban|posisi|yanıt|cevap|görüş|trả lời|quan điểm|जवाब|पक्ष`);
const TIGHT_LEADS = '回答|答案|立場|立场|답변|입장';

/** Words that make a name with the letter after them: "vitamin C", "plan B". */
const NAMES = words(`vitamin\\p{L}*|witamin\\p{L}*|вітамін\\p{L}*|विटामिन|hepatitis|h[eé]patite|epatite|hepatite|wątroby typu|гепатит\\p{L}*|influenza|flu|gripe|grippe|
  plans?|plano|plany|piano|pla|план\\p{L}*|rencana|kế hoạch|groups?|groupes?|grup\\p{L}*|grupp[eio]|gruppen|groep|груп\\p{L}*|types?|tip[oi]s?|tipus|typ|typen|typu|tipe|тип\\p{L}*|
  class|classes|clases?|classe|klass[ei]n?|klas\\p{L}|клас\\p{L}*|kelas|series?|seria|grades?|levels?|nivel|points?|puntos?|punt|ponto|punt[oi]|punkt\\p{L}*|точк\\p{L}*|titik|nokta|(?<![Qq]uan\\s)điểm|
  appendix|ap[eé]ndice|anexo|annexe?|anhang|figur[ae]?|sections?|secci[oó]n|drive|unidad|bomb[ae]?|scenarios?|escenarios?|cenários?|scenari[oe]?|szenario|сценарі\\p{L}*|skenario|senaryo|prote[ií]n[ae]?|
  blood|languages?|lenguaje|llenguatge|linguagem|langage|linguaggio|sprache|taal|bahasa|dili|ngôn ngữ|мов\\p{L}`);
const TIGHT_NAMES = '维生素|維生素|维他命|維他命|ビタミン|비타민|计划|計劃|計画|プラン|플랜|肝炎';
/** Words that make a name with the letter before them: "C language", "B cells". */
const NAMED = 'vitamins?|cells?|lymphocytes?|major|minor|[Mm]ajeur|mineur|mayor|menor|Dur|Moll|levels?|movies?|language|compiler|code|drive|sharp|flat';
const TIGHT_NAMED = '[型级級股站类類급형]|细胞|細胞|语言|語言|言語|細胞|クラス|グループ|ランク|プラン|등급|언어|그룹|세포';
const TESTS = 'tests?|testing|testen|prueba|pruebas|testes?|тест\\p{L}*';

const ANY = listOf('[A-H]');
const NOT_ANSWERS = [
  `(?<!\\p{L})(?:${NAMES})\\s${BEFORE}${ANY}${AFTER}`,
  `(?:${TIGHT_NAMES})\\s?${ANY}${AFTER}`,
  `${BEFORE}[A-H]\\s(?:${NAMED})(?!\\p{L})`,
  `${BEFORE}[A-H]\\s?(?:${TIGHT_NAMED})`,
  `(?<!\\p{L})(?:${words(TESTS)})\\sA/B|${BEFORE}A/B[\\s-](?:${TESTS})(?!\\p{L})`,
  // "From A to B".
  `(?<!\\p{L})(?:${words('from|de|del?|von|van|da|od|від|dari|từ')})\\sA\\s(?:to|a|à|para|nach|naar|do|до|ke|đến)\\sB(?!\\p{L})`,
  // "Written in C".
  `(?<!\\p{L})(?:${words('writ|cod|program|escri|scritt|écrit|geschrieben|geschreven|napisan|написан')})\\p{L}*\\s(?:in|en|em|w|на|dalam)\\sC${AFTER}`,
  // Years ("a. C."), and the letters of names ("Franklin D. Roosevelt", "C. S. Lewis", "Washington D. C.").
  '(?<![\\p{L}.])[aAdD]\\.\\s?C(?!\\p{L})',
  '(?<!\\p{L})\\p{Lu}\\.\\s\\p{Lu}\\.',
  `(?<!(?<!\\p{L})(?:${LEADS})\\s)(?<=\\p{Lu}\\p{Ll}+\\s)[A-H]\\.(?=\\s\\p{Lu}\\p{Ll})`,
].map((pattern) => new RegExp(pattern, 'gu'));

const SENTENCE_START = /(?:^|[.;:!?¿¡…\n([«“„"‘|—–•。！？：；（「『]|\d\))\s*$/u;
/** Verbs and other words that come after an answer's letter, and not after the word "A". Here the ones that also do not come after "E", which is "and" in Italian and Portuguese. */
const VERBS = `(?:is|are|has|have|was|does|do|did|can|could|would|should|will)(?:n['’]t)?|cannot|vs|versus|only|also|gives|says|wins|offers|explains|argues|claims|states|notes|adds|covers|includes|mentions|misses|omits|lacks|ignores|fails|gets|goes|makes|takes|provides|proposes|recommends|suggests|agrees|disagrees|differs|defends|insists|accepts|rejects|admits|thinks|believes|sees|wants|needs|puts|focuses|treats|uses|keeps|leaves|stands|remains|comes|shows|points|prefers|supports|considers|warns|assumes|concludes|contradicts|overstates|
  es|son|está|tienen|gana|ofrece|explica|sostiene|niega|defiende|afirma|señala|añade|incluye|menciona|omite|ignora|falla|acierta|propone|recomienda|sugiere|coincide|discrepa|difiere|insiste|acepta|rechaza|admite|cree|piensa|considera|quiere|pone|deja|usa|cita|concluye|advierte|matiza|reconoce|plantea|prefiere|aporta|exige|pide|mantiene|responde|trata|resume|resulta|también|sí|frente|contra|
  té|és|diu|dona|guanya|ofereix|sosté|nega|defensa|afegeix|inclou|recomana|creu|accepta|rebutja|reconeix|manté|
  a|est|ont|dit|donne|gagne|offre|explique|soutient|nie|défend|affirme|ajoute|inclut|mentionne|omet|ignore|recommande|suggère|insiste|accepte|rejette|pense|croit|considère|reste|propose|estime|ne|
  ist|sind|hat|haben|gibt|sagt|gewinnt|bietet|erklärt|behauptet|bestreitet|nennt|betont|fügt|enthält|erwähnt|ignoriert|schlägt|empfiehlt|stimmt|widerspricht|besteht|akzeptiert|lehnt|hält|meint|glaubt|sieht|will|bleibt|geht|verteidigt|liefert|kann|dagegen|hingegen|jedoch|aber|
  heeft|geeft|zegt|wint|biedt|legt|beweert|ontkent|noemt|voegt|bevat|vermeldt|negeert|stelt|raadt|vindt|denkt|ziet|wil|blijft|gaat|verdedigt|kan|
  jest|ma|mówi|daje|wygrywa|oferuje|wyjaśnia|twierdzi|zaprzecza|podaje|dodaje|zawiera|wspomina|pomija|proponuje|zaleca|uważa|sądzi|broni|zgadza|odrzuca|akceptuje|
  adalah|memberi|memberikan|mengatakan|menang|menawarkan|menjelaskan|menyatakan|menolak|menambahkan|menyebut|menyebutkan|mengabaikan|mengusulkan|menyarankan|setuju|menganggap|tidak|lebih|juga|
  en|daha|diyor|veriyor|ise|kazanıyor|sunuyor|açıklıyor|savunuyor|reddediyor|ekliyor|öneriyor|kabul|değil|haklı|
  là|có|cho|nói|thắng|đưa|giải|khẳng|phủ|nêu|thêm|bỏ|đề|đồng|không|cũng|tốt|thiếu|bảo`;
const VERBS_OF_A = `no(?! ser)|se|dice|da|tiene|è|é|ha|hanno|tem|têm|não|non|diz|dá|ganha|vince|oferece|sustenta|nega|defende|acrescenta|inclui|sugere|aceita|rejeita|acha|acredita|mantém|também|spiega|sostiene|difende|aggiunge|include|propone|consiglia|suggerisce|accetta|rifiuta|crede|pensa|ritiene|resta|anche|offre|concorda|discorda`;
const OPEN = '[:;)\\]»”"’!?=<>≈→|]|\\.(?!\\.)|\\s(?:[=<>≈→|—–/]|\\(\\p{Lu})|[—–、。」』）：，]';
const followedBy = (verbs: string, signs: string): RegExp => new RegExp(`^(?:$|${ENDINGS}|${signs}|\\s?(?![${LATIN}])\\p{L}|\\s?\\p{Script=Cyrillic}|\\s(?:${verbs.replace(/\s*\n\s*/g, '')})(?![\\p{L}-]))`, 'u');
const AFTER_A = followedBy(`${VERBS}|${VERBS_OF_A}`, `${OPEN}|,`);
const AFTER_E = followedBy(VERBS, OPEN);

const AFTER_LEAD = new RegExp(`(?:(?<!\\p{L})(?:${LEADS})\\s|(?:${TIGHT_LEADS})\\s?)$`, 'u');
/** German writes its nouns with a capital letter, so after these "A" is not in a name such as "A Coruña". */
const GERMAN = /(?<!\p{L})(?:dass|weil|da|wenn|während|obwohl|wobei|nur|auch|hat|nennt|gibt|liefert|und|bei|für)\s$/u;

/** Where the letters of answers are in the text. `count`: how many answers there are. */
export function answerLetters(text: string, count: number): number[] {
  if (count < 1) return [];
  const list = listOf(`[A-${'ABCDEFGH'[count - 1]}]`);
  let left = text;
  for (const pattern of NOT_ANSWERS) left = left.replace(pattern, (name) => 'x'.repeat(name.length));
  return [...left.matchAll(new RegExp(`${BEFORE}${list}${AFTER}`, 'gu'))].flatMap(({ 0: found, index }) => {
    const before = left.slice(0, index);
    const after = left.slice(index + found.length);
    const isAnswer = found.length > 1 || AFTER_LEAD.test(before) || !isWord(found, before, after);
    return isAnswer ? lettersIn(found, index) : [];
  });
}

const lettersIn = (list: string, from: number): number[] => [...list.matchAll(/[A-H]/g)].map(({ index }) => from + index);

/** "A good answer", "E poi", "A Coruña", "10 A". */
function isWord(letter: string, before: string, after: string): boolean {
  if (/\p{N}\s$/u.test(before)) return true;
  if (letter !== 'A' && letter !== 'E') return false;
  if (SENTENCE_START.test(before)) return !(letter === 'A' ? AFTER_A : AFTER_E).test(after);
  return letter === 'A' && /^\s\p{Lu}\p{Ll}/u.test(after) && !GERMAN.test(before);
}
