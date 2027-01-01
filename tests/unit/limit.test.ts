import { JSDOM } from 'jsdom';
import { expect, test } from 'vitest';
import { findLimit, limitEnds, saysLimit } from '../../src/core/limit.ts';

/** Thursday 31 December 2026, 14:00. */
const NOW = new Date(2026, 11, 31, 14, 0);
const at = (...parts: [number, number, number, number, number]): number => new Date(...parts).getTime();

test('test_limit_time_is_read_as_sites_write_it', () => {
  const times: [string, number | null][] = [
    ['5-hour limit reached - resets 3pm', at(2026, 11, 31, 15, 0)],
    ["You've reached your weekly limit. It resets Monday at 9:30 AM.", at(2027, 0, 4, 9, 30)],
    ["You've reached your limit until Jan 1, 1:32 PM.", at(2027, 0, 1, 13, 32)],
    ['Please try again after 11:05 AM.', at(2027, 0, 1, 11, 5)],
    ['Try again in 2 hours and 15 minutes', at(2026, 11, 31, 16, 15)],
    ['Has alcanzado el límite. Se restablece a las 18:40', at(2026, 11, 31, 18, 40)],
    ['Has alcanzado el límite hasta el 2 de enero a las 7:00', at(2027, 0, 2, 7, 0)],
    ['Vuelve a intentarlo dentro de 3 horas', at(2026, 11, 31, 17, 0)],
    ['You may try again tomorrow', at(2027, 0, 1, 23, 59)],
    ['You reached your limit of 40 messages', null],
  ];
  for (const [text, expected] of times) expect([text, limitEnds(text, NOW)]).toEqual([text, expected]);
});

test('test_limit_is_found_in_a_notice_and_not_in_the_conversation', () => {
  const doc = (html: string): Document => new JSDOM(html).window.document;
  const notice = '<nav>Limit reached yesterday</nav><main><div>Hello</div><div role="alert"><p>You have hit your limit.</p> <p>Resets at 4 PM</p></div></main>';
  expect(findLimit(doc(notice), ['Hello'], NOW)).toEqual({ ends: at(2026, 11, 31, 16, 0) });
  expect(findLimit(doc('<nav>Limit reached yesterday</nav><main>Hello</main>'), ['Hello'], NOW)).toBeNull();
  const long = `${'Long text about roads. '.repeat(30)} The speed limit was reached.`;
  expect(findLimit(doc(`<main><p>${long}</p><p>The speed limit was reached.</p></main>`), [long], NOW)).toBeNull();
});

test('test_limit_of_mistral_is_found_as_it_was_seen', () => {
  const night = new Date(2027, 0, 1, 23, 51);
  const page = (when: string): Document => new JSDOM(`<main><div><div>21:24</div><div><div><h3>Has agotado tus mensajes por ahora</h3><p>Habrá más mensajes ${when}.</p></div><button>Actualizar a Pro</button></div></div></main>`).window.document;
  expect(findLimit(page('el sábado a las 0:13 (en 22 minutos)'), [], night)).toEqual({ ends: night.getTime() + 22 * 60_000 });
  expect(findLimit(page('el sábado a las 0:13'), [], night)).toEqual({ ends: at(2027, 0, 2, 0, 13) });
});

test('test_limit_is_read_in_every_language_of_the_page', () => {
  const night = new Date(2027, 0, 1, 23, 51);
  const notices: [string, string, string, string][] = [
    ['en', "You're out of messages for now", 'You have reached your limit', 'in 22 minutes'],
    ['es', 'Has agotado tus mensajes por ahora', 'Has alcanzado el límite', 'dentro de 22 minutos'],
    ['ca', 'Has esgotat els teus missatges', 'Has arribat al límit', 'd’aquí a 22 minuts'],
    ['de', 'Du hast deine Nachrichten aufgebraucht', 'Du hast dein Limit erreicht', 'in 22 Minuten'],
    ['fr', 'Vous avez épuisé vos messages', 'Vous avez atteint la limite', 'dans 22 minutes'],
    ['it', 'Hai esaurito i messaggi', 'Hai raggiunto il limite', 'tra 22 minuti'],
    ['pt-BR', 'Você esgotou suas mensagens', 'Você atingiu o limite', 'em 22 minutos'],
    ['pt-PT', 'Esgotou as suas mensagens', 'Atingiu o limite', 'dentro de 22 minutos'],
    ['nl', 'Je berichten zijn opgebruikt', 'Je hebt je limiet bereikt', 'over 22 minuten'],
    ['pl', 'Wyczerpano wiadomości', 'Osiągnięto limit', 'za 22 minuty'],
    ['uk', 'Ви вичерпали повідомлення', 'Ви досягли ліміту', 'через 22 хвилини'],
    ['tr', 'Mesajlarınız tükendi', 'Sınıra ulaştınız', '22 dakika sonra'],
    ['id', 'Pesan Anda habis', 'Anda telah mencapai batas', 'dalam 22 menit'],
    ['vi', 'Bạn đã hết tin nhắn', 'Bạn đã đạt giới hạn', 'sau 22 phút nữa'],
    ['hi', 'आपके संदेश समाप्त हो गए', 'आप सीमा तक पहुँच गए', '22 मिनट में'],
    ['ja', 'メッセージを使い切りました', '上限に達しました', '22 分後'],
    ['ko', '메시지를 모두 사용했습니다', '한도에 도달했습니다', '22분 후'],
    ['zh-CN', '您的消息已用完', '已达到使用上限', '22分钟后'],
    ['zh-TW', '您的訊息已用完', '已達到使用上限', '22 分鐘後'],
  ];
  const end = at(2027, 0, 4, 15, 30);
  for (const [language, over, reached, span] of notices) {
    const tag = (options: Intl.DateTimeFormatOptions): string => new Date(end).toLocaleString(language, { hour: 'numeric', minute: '2-digit', ...options });
    expect([language, saysLimit(over), saysLimit(reached)]).toEqual([language, true, true]);
    expect([language, limitEnds(`${over}. ${span}`, night)]).toEqual([language, night.getTime() + 22 * 60_000]);
    for (const text of [tag({ weekday: 'long' }), tag({ day: 'numeric', month: 'long' }), tag({ day: 'numeric', month: 'short' }), tag({ weekday: 'long', hour12: true })]) {
      expect([language, text, limitEnds(text, night)]).toEqual([language, text, end]);
    }
  }
});

test('test_limit_time_is_not_taken_from_other_numbers', () => {
  const noon = new Date(2027, 0, 1, 14, 0);
  const times: [string, number | null][] = [
    ['请在下午3点30分后重试', at(2027, 0, 1, 15, 30)],
    ['已达到上限，1月3日后重置', at(2027, 0, 3, 23, 59)],
    ['한도에 도달했습니다. 1월 3일 후', at(2027, 0, 3, 23, 59)],
    ['5시간 한도에 도달했습니다', null],
    ['1小时30分钟后重试', at(2027, 0, 1, 15, 30)],
    ['You sent 100 messages over 24 hours. Resets at 2:20 PM', at(2027, 0, 1, 14, 20)],
    ['You have reached your limit. Upgrade for $20.00/month', null],
    ['Limite atteinte. Passez à Pro pour 20.00 €', null],
    ['Spróbuj ponownie w środę o 15:00', at(2027, 0, 6, 15, 0)],
    ['Спробуйте в суботу о 15:00', at(2027, 0, 2, 15, 0)],
    ["Спробуйте у п'ятницу о 15:00", at(2027, 0, 1, 15, 0)],
    ['Over 1 minuut', at(2027, 0, 1, 14, 1)],
  ];
  for (const [text, expected] of times) expect([text, limitEnds(text, noon)]).toEqual([text, expected]);
});

test('test_limit_is_not_seen_where_waiting_changes_nothing', () => {
  for (const text of ['Length limit reached, please start a new chat', '5-hour limit resets 3pm - continuing with usage credits', '1 message remaining until 3 PM', 'Approaching weekly limit', 'Server is busy. Please try again later', 'Send a message',
    'Has alcanzado el límite de longitud de este chat', 'No more messages', 'Keine Nachrichten', 'Es konnten keine Nachrichten geladen werden', 'Geen berichten', 'Xem hết tin nhắn', '메시지가 없습니다',
    'You have no messages yet', 'You have no new messages', 'Du hast keine Nachrichten', 'Je hebt geen berichten', 'Non hai più messaggi', 'Bạn không còn tin nhắn nào',
    'Du hast das Zeichenlimit überschritten', 'Has superado el límite de caracteres', 'Conversation limit reached']) {
    expect([text, saysLimit(text)]).toEqual([text, false]);
  }
  for (const text of ['You are out of free messages until 3 PM', 'Messages too frequent. Try again later.', 'Too many requests', 'Free limit reached', "You've hit your weekly chat limit.", 'No te quedan mensajes gratuitos hasta las 15:00',
    'No more messages until 3 PM', 'Keine Nachrichten mehr bis 15 Uhr', 'Geen berichten meer tot 15:00', 'Sem mais mensagens até às 15:00', 'Limit erreicht. Jetzt Abo verlängern']) {
    expect([text, saysLimit(text)]).toEqual([text, true]);
  }
});

test('test_limit_in_a_long_message_does_not_count_when_the_page_shows_it_without_its_marks', () => {
  const long = `${'Texto sobre carreteras. '.repeat(30)} **Has agotado** tus [mensajes](https://example.com).`;
  const page = new JSDOM('<main><p><b>Has agotado</b> tus mensajes.</p></main>').window.document;
  expect(findLimit(page, [long.replace('(https://example.com)', '')], NOW)).toBeNull();
});
