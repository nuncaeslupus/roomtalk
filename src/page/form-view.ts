import { PLUGINS } from '#plugins';
import { nameOf } from '../core/export.ts';
import type { RoomRequest, ToolId } from '../core/room.ts';
import type { ChatbotId } from '../shared/chatbots.ts';
import { t } from '../shared/i18n.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { bubble, byId, element } from './dom.ts';
import { roomLanguage } from './language.ts';

const OFFERS_DEEP: boolean = false;
const MAX_ROUNDS = 5;
const TOPICS = [1, 3, 5, 8, 12];
const USUAL_TOPICS = 5;
/** The chatbots of the last room. */
const CHOSEN_KEY = 'chatbots';

async function readRequest(form: HTMLFormElement): Promise<RoomRequest> {
  const data = new FormData(form);
  const tool = data.get('tool') as ToolId;
  const chatbots = data.getAll('chatbot') as ChatbotId[];
  const first = data.get(tool === 'research' ? 'lead' : 'first') as ChatbotId;
  const isCompare = tool === 'compare';
  return {
    tool,
    question: String(data.get('question')).trim(),
    language: await roomLanguage(String(data.get('question'))),
    chatbots: isCompare ? chatbots : [first, ...chatbots.filter((id) => id !== first)],
    evaluator: tool !== 'research' && data.has('judging') ? (data.get('evaluator') as ChatbotId) : null,
    rounds: isCompare ? 1 : Number(data.get(tool === 'research' ? 'topics' : 'rounds')),
    ...(tool === 'research' && { asksFirst: data.has('asks-first'), stopsEach: data.has('stops-each'), deep: data.has('deep') && first !== 'gemini' && chatbots.includes('gemini') }),
  };
}

export function setUpForm(opened: (id: string) => void): void {
  const form = byId<HTMLFormElement>('new-room');
  const field = <T extends HTMLElement = HTMLSelectElement>(name: string): T => form.elements.namedItem(name) as unknown as T;
  const question = field<HTMLTextAreaElement>('question');
  const terms = field<HTMLInputElement>('terms');
  const before = localStorage.getItem(CHOSEN_KEY)?.split(',') ?? ['chatgpt', 'gemini'];
  for (const { id } of PLUGINS) {
    const box = element('input');
    Object.assign(box, { type: 'checkbox', name: 'chatbot', value: id, checked: before.includes(id) });
    byId('chatbots').append(element('label', 'check', box, bubble(id), nameOf(id)));
    field('evaluator').add(new Option(nameOf(id), id));
  }
  for (let count = 1; count <= MAX_ROUNDS; count++) field('rounds').add(new Option(String(count), String(count), count === 3, count === 3));

  for (const count of TOPICS) field('topics').add(new Option(String(count), String(count), count === USUAL_TOPICS, count === USUAL_TOPICS));

  let leadPicked = false;
  const showOptions = (): void => {
    const data = new FormData(form);
    for (const part of form.querySelectorAll<HTMLElement>('[data-tool]')) part.hidden = !part.dataset.tool!.split(' ').includes(String(data.get('tool')));
    field('evaluator').disabled = !data.has('judging');
    const chosen = data.getAll('chatbot') as ChatbotId[];
    for (const select of [field('first'), field('lead')]) {
      // The owner's researches always had Claude as their lead. Another one stays once it is picked.
      const before = select.name === 'lead' && !leadPicked ? 'claude' : select.value;
      select.replaceChildren(...chosen.map((id) => new Option(nameOf(id), id, false, id === before)));
    }
    byId('lead-hint').hidden = data.get('tool') !== 'research' || field('lead').value !== 'gemini';
    // Not offered until its report was read once in the real site.
    byId('deep').hidden = !OFFERS_DEEP || data.get('tool') !== 'research' || field('lead').value === 'gemini' || !chosen.includes('gemini');
    byId('form-problem').textContent = chosen.length < 2 ? t('roomMinimum') : '';
  };
  form.addEventListener('change', (event) => {
    leadPicked ||= event.target === field('lead');
    showOptions();
  });
  showOptions();

  // Asked once: the answer stays.
  void chrome.storage.local.get('termsAccepted').then(({ termsAccepted }) => {
    terms.checked = Boolean(termsAccepted);
    byId('terms').hidden = terms.checked;
  });

  /** Says what is missing, next to where it is missing. */
  const mark = (input: HTMLElement, problem: string, text: string): void => {
    input.toggleAttribute('aria-invalid', Boolean(text));
    byId(problem).textContent = text;
  };
  question.addEventListener('input', () => mark(question, 'question-problem', ''));
  terms.addEventListener('change', () => mark(terms, 'form-problem', ''));

  question.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    form.requestSubmit();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (new FormData(form).getAll('chatbot').length < 2) return;
    if (!question.value.trim()) {
      mark(question, 'question-problem', t('questionMissing'));
      return question.focus();
    }
    if (!terms.checked) {
      // Leaving the question is a change of the form, which empties the message: focus first.
      terms.focus();
      return mark(terms, 'form-problem', t('termsMissing'));
    }
    void readRequest(form).then(async (request) => {
      localStorage.setItem(CHOSEN_KEY, request.chatbots.join());
      question.value = '';
      byId('terms').hidden = true;
      await chrome.storage.local.set({ termsAccepted: true });
      opened(String(await chrome.runtime.sendMessage({ order: 'start', request } satisfies RoomOrder)));
    });
  });
}
