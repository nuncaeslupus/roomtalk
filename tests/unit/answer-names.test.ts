import { describe, expect, test } from 'vitest';
import { answerLetters } from '../../src/core/answer-names.ts';
import { ROOM_TEXTS } from '../../src/core/languages/index.ts';

/** The text with each letter that was found between brackets. */
const marked = (text: string, count = 6): string => {
  const places = answerLetters(text, count);
  return [...text].map((char, index) => (places.includes(index) ? `[${char}]` : char)).join('');
};

describe('the letters of the answers in what a judge writes', () => {
  test.each([
    ['La respuesta C es la mejor.', 'La respuesta [C] es la mejor.'],
    ['Las respuestas A, B y D coinciden', 'Las respuestas [A], [B] y [D] coinciden'],
    ['La A es la mejor, y la B es corta.', 'La [A] es la mejor, y la [B] es corta.'],
    ['Answer A is better than B.', 'Answer [A] is better than [B].'],
    ['A is the best because it is short.', '[A] is the best because it is short.'],
    ['A and B agree. C: too short', '[A] and [B] agree. [C]: too short'],
    ['Answers A, B, and C', 'Answers [A], [B], and [C]'],
    ['La resposta A és la millor', 'La resposta [A] és la millor'],
    ['Antwort A und B', 'Antwort [A] und [B]'],
    ['Antwoord A en B', 'Antwoord [A] en [B]'],
    ['Odpowiedź A jest najlepsza', 'Odpowiedź [A] jest najlepsza'],
    ['Відповідь A найкраща', 'Відповідь [A] найкраща'],
    ['Jawaban A dan B', 'Jawaban [A] dan [B]'],
    ['Câu trả lời A tốt nhất', 'Câu trả lời [A] tốt nhất'],
    ['जवाब A और B', 'जवाब [A] और [B]'],
    ["Yanıt A'nın", "Yanıt [A]'nın"],
    ['回答Aが最も良い。回答 B は短い', '回答[A]が最も良い。回答 [B] は短い'],
    ['답변 A가 가장 좋습니다', '답변 [A]가 가장 좋습니다'],
    ['因为回答A和B很好', '因为回答[A]和[B]很好'],
    ['A may be right, B may not', '[A] may be right, [B] may not'],
    ['A weighs the first option; B weighs the second', '[A] weighs the first option; [B] weighs the second'],
    ['On this point A and B agree', 'On this point [A] and [B] agree'],
    ['En este punto B y C coinciden', 'En este punto [B] y [C] coinciden'],
    ["A accepted B's point", "[A] accepted [B]'s point"],
    ['A never says it. A solo lo dice', '[A] never says it. [A] solo lo dice'],
    ['A clearly states it', '[A] clearly states it'],
    ['Choose B. It is cheaper.', 'Choose [B]. It is cheaper.'],
    ['Elige B. Es más barata.', 'Elige [B]. Es más barata.'],
    ['In 2024 B said so', 'In 2024 [B] said so'],
    ['A destaca el precio', '[A] destaca el precio'],
    ['Según A, no', 'Según [A], no'],
    ['A sostiene que sí; B lo niega', '[A] sostiene que sí; [B] lo niega'],
    ['mientras que B y C no', 'mientras que [B] y [C] no'],
    ['Lo dice solo una (C)', 'Lo dice solo una ([C])'],
    ['la postura de A', 'la postura de [A]'],
    ['«A» y «B»', '«[A]» y «[B]»'],
    ['Frente a B, C insiste', 'Frente a [B], [C] insiste'],
    ['A, B y C coinciden; D discrepa', '[A], [B] y [C] coinciden; [D] discrepa'],
    ['es de D con A', 'es de [D] con [A]'],
    ['Tanto A como B', 'Tanto [A] como [B]'],
    ['B no lo acepta', '[B] no lo acepta'],
    ['Solo D cree', 'Solo [D] cree'],
    ['las posturas B y C', 'las posturas [B] y [C]'],
    ['Prefiero A a B.', 'Prefiero [A] a [B].'],
    ['La mejor es B. C es corta.', 'La mejor es [B]. [C] es corta.'],
    ['Es mejor que la A. La otra no.', 'Es mejor que la [A]. La otra no.'],
    ['A no menciona el precio', '[A] no menciona el precio'],
    ['Coinciden (A, B y D)', 'Coinciden ([A], [B] y [D])'],
    ['A vs B', '[A] vs [B]'],
    ['A (ChatGPT) gana', '[A] (ChatGPT) gana'],
    ["A doesn't say it, unlike B", "[A] doesn't say it, unlike [B]"],
    ["As A says, B's plan is short", "As [A] says, [B]'s plan is short"],
    ['Answers A–D agree', 'Answers [A]–[D] agree'],
    ["l'A i la B", "l'[A] i la [B]"],
    ["Selon A, oui ; D n'est pas d'accord", "Selon [A], oui ; [D] n'est pas d'accord"],
    ['A a raison, B ne le dit pas', '[A] a raison, [B] ne le dit pas'],
    ['weil A Beispiele nennt und B Fehler hat', 'weil [A] Beispiele nennt und [B] Fehler hat'],
    ['A nennt Beispiele, B nicht', '[A] nennt Beispiele, [B] nicht'],
    ['Standpunt A en B; C zegt niets', 'Standpunt [A] en [B]; [C] zegt niets'],
    ['Stanowisko A jest lepsze niż B', 'Stanowisko [A] jest lepsze niż [B]'],
    ['Позиція A краща, ніж B. A каже інше', 'Позиція [A] краща, ніж [B]. [A] каже інше'],
    ['Posizione A e C. A è breve, E is long', 'Posizione [A] e [C]. [A] è breve, [E] is long'],
    ['Posição B; só C discorda. A não diz', 'Posição [B]; só [C] discorda. [A] não diz'],
    ['Posisi A lebih baik daripada B', 'Posisi [A] lebih baik daripada [B]'],
    ["Görüş A ve B. B'nin planı, A'ya göre", "Görüş [A] ve [B]. [B]'nin planı, [A]'ya göre"],
    ['Quan điểm A và B. A không nói', 'Quan điểm [A] và [B]. [A] không nói'],
    ['पक्ष A और B। C में कमी है', 'पक्ष [A] और [B]। [C] में कमी है'],
    ['立場AとB。Cは短い', '立場[A]と[B]。[C]は短い'],
    ['立场A和B一致，C更短', '立场[A]和[B]一致，[C]更短'],
    ['입장 A와 B. C는 짧습니다', '입장 [A]와 [B]. [C]는 짧습니다'],
    ['A가 B보다 낫습니다', '[A]가 [B]보다 낫습니다'],
  ])('test_letters_found: %s', (text, expected) => expect(marked(text)).toBe(expected));

  test.each([
    'A good answer has examples.', 'A pesar de todo, es buena.', 'Protágoras (siglo V a. C.) dijo', 'La vitamina C es buena.', 'Vitamin C is good.',
    'entre A Coruña y Madrid', 'la C++ de siempre', 'Hepatitis B and C', 'Es del año 400 a. C: nada', 'Plan B',
    'Q&A, M&A, R&D, I+D', 'The U.S.A. and a Ph.D. in S.A.', 'In 500 B.C. it was', 'Team B, Medicare Part B, the letter C', 'Python, C y Java', 'E = mc²', 'C and D vitamins', 'Vitamins B6 and C',
    'A clearly wrong answer', 'Q & A, I + D, D&D', 'E. coli and C. difficile', 'Phase B, step B, modelo A', 'A lo largo del debate',
    'A. First point', 'B) Segundo punto', 'D. Juan vino',
    'ir de A a B',
    'Going from A to B is easy.',
    'A mi juicio, es buena.',
    'A veces falla.',
    'A great start. A famous case.',
    'A (rather) short answer',
    'In Galicia, A Coruña is big.',
    'E poi basta. E, inoltre, costa.',
    'E não só isso',
    "C'est bon, D'abord",
    'C. S. Lewis wrote it',
    'Franklin D. Roosevelt won',
    'Washington D. C. is far',
    'Está escrito en C y en C++',
    'The C language, B cells, an A/B test',
    'Vitaminas A, B y C',
    'Вітамін C і план B',
    '维生素C和B型',
    'ビタミンCとC言語',
    '비타민 C',
    'Un 25 °C, 10 A, A4, B12, E-mail',
    'Kế hoạch B',
    'A mon avis, oui',
    'A jeśli nie?',
  ])('test_letters_ignored: %s', (text) => expect(marked(text)).toBe(text));

  test.each(['A', 'B:', 'E', 'A, C'])('test_letters_alone_in_a_cell_or_bold: %s', (text) => expect(marked(text)).toBe(text.replace(/[A-H]/g, '[$&]')));

  test.each(Object.entries(ROOM_TEXTS))('test_prompts_ask_for_a_word_that_is_found: %s', (_, say) => {
    for (const [word, prompt] of [[say.answer, say.promptEvaluate], [say.position, say.promptConclude]] as const) {
      const asked = new RegExp(`${word} ?A`, 'iu').exec(prompt)?.[0];
      expect(marked(`${asked}`)).toBe(`${asked}`.replace(/A$/, '[A]'));
    }
  });

  test('test_letters_only_of_answers_that_exist', () => expect(marked('Answer C', 2)).toBe('Answer C'));
});
