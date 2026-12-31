/** Finds where a judge names an answer by its letter, so the page can say whose it is. The letter alone is also a word ("A" in English) or part of a name ("vitamin C"), so what is around it has to say that it is an answer. */

/** Words that come before the letter of an answer. */
const LEADS = [
  'answers?', 'responses?', 'positions?', 'options?', 'respuestas?', 'posici[oó]n(?:es)?', 'opci[oó]n(?:es)?', 'réponses?', 'antwort(?:en)?', 'rispost[ae]', 'respost[ae]s?',
  'antwoord(?:en)?', 'odpowied(?:ź|zi)', 'відповід(?:ь|і)', 'jawaban', 'trả lời', 'जवाब',
  'las?', 'between', 'entre', 'both', 'than',
];
/** Words of languages that put the letter, or what follows it, without a space. */
const TIGHT_LEADS = '回答|答案|답변|[Yy]anıt|[Cc]evap';
const JOINS = '(?:,? (?:and|or|y|e|o|u|i|et|ou|und|oder|en|of|dan|atau|ve|veya|і|та|або|và|hoặc|lub|और|या) | ?[和与與或と、] ?|, | ?/ ?| ?& ?)';
const VERBS = 'is|are|has|have|was|gives|says|es|son|tiene|tienen|da|dice|gana|wins';

/** Where the letters of answers are in the text. `count`: how many answers there are. `isAlone`: the text is all that is in bold, in a title or in a cell. */
export function answerLetters(text: string, count: number, isAlone = false): number[] {
  if (count < 1) return [];
  const letter = `[A-${'ABCDEFGH'[count - 1]}]`;
  const list = `${letter}(?:${JOINS}${letter})*`;
  const leads = LEADS.map((word) => `[${word[0]!.toUpperCase()}${word[0]}]${word.slice(1)}`).join('|');
  // Not the start of a word, of "C++" or of "A Coruña".
  const end = "(?![\\p{L}\\p{N}+#'’]|\\.\\p{L}|\\s\\p{Lu}\\p{Ll})";
  const patterns = [
    `(?<![\\p{L}\\p{N}])(?:${leads})\\s(?<list>${list})${end}`,
    `(?<!\\p{Script=Latin})(?:${TIGHT_LEADS})\\s?(?<list>${list})(?![\\p{Script=Latin}\\p{N}+#])`,
    // At the start of a sentence: "A is the best", "A and B agree", "C: too short".
    `(?<=^\\s*|[.;:!?¿¡«“"(]\\s?)(?<!(?<!\\p{L})\\p{L}\\.\\s?)(?<list>${letter}(?:${JOINS}${letter})+)${end}`,
    `(?<=^\\s*|[.;:!?¿¡«“"(]\\s?)(?<!(?<!\\p{L})\\p{L}\\.\\s?)(?<list>${letter})(?=\\s(?:${VERBS})(?!\\p{L})|\\s?[:—–](?:\\s|$))`,
    ...(isAlone ? [`^\\s*(?<list>${list})[:.]?\\s*$`] : []),
  ];
  const places = new Set<number>();
  for (const pattern of patterns) {
    for (const match of text.matchAll(new RegExp(pattern, 'gud'))) {
      const [from, to] = match.indices!.groups!.list!;
      for (const { index } of text.slice(from, to).matchAll(/[A-H]/g)) places.add(from + index);
    }
  }
  return [...places].sort((a, b) => a - b);
}
