import { PLUGINS } from '#plugins';
import type { RoomLanguage } from '../core/code.ts';
import { nameOf } from '../core/export.ts';
import type { RoomRequest, ToolId } from '../core/room.ts';
import type { ChatbotId } from '../shared/chatbots.ts';
import type { RoomOrder } from '../shared/messages.ts';
import { byId } from './dom.ts';

function readRequest(form: HTMLFormElement): RoomRequest {
  const data = new FormData(form);
  const tool = data.get('tool') as ToolId;
  const first = data.get('first') as ChatbotId;
  const all = PLUGINS.map((plugin) => plugin.id);
  return {
    tool,
    question: String(data.get('question')).trim(),
    language: data.get('language') as RoomLanguage,
    chatbots: tool === 'compare' ? all : [first, ...all.filter((id) => id !== first)],
    evaluator: tool === 'compare' ? ((data.get('evaluator') || null) as ChatbotId | null) : null,
    rounds: tool === 'compare' ? 1 : Number(data.get('rounds')),
  };
}

export function setUpForm(opened: (id: string) => void): void {
  const form = byId<HTMLFormElement>('new-room');
  const field = <T extends HTMLElement = HTMLSelectElement>(name: string): T => form.elements.namedItem(name) as unknown as T;
  for (const { id } of PLUGINS) {
    field('first').add(new Option(nameOf(id), id));
    field('evaluator').add(new Option(nameOf(id), id));
  }
  const page = chrome.i18n.getUILanguage();
  const names = new Intl.DisplayNames(page, { type: 'language' });
  for (const option of field('language').options) option.textContent = names.of(option.value) ?? option.value;
  field('language').value = page.startsWith('es') ? 'es' : 'en';

  const showOptions = (): void => {
    const tool = String(new FormData(form).get('tool'));
    for (const part of form.querySelectorAll<HTMLElement>('[data-tool]')) part.hidden = part.dataset.tool !== tool;
    // A hidden field must not stop the form.
    field<HTMLInputElement>('rounds').disabled = tool !== 'conversation';
  };
  form.addEventListener('change', showOptions);
  showOptions();

  void chrome.storage.local.get('termsAccepted').then(({ termsAccepted }) => {
    field<HTMLInputElement>('terms').checked = Boolean(termsAccepted);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const { availLeft, availTop, availWidth, availHeight } = screen as Screen & { availLeft: number; availTop: number };
    const order: RoomOrder = {
      order: 'start',
      request: readRequest(form),
      area: { left: availLeft, top: availTop, width: availWidth, height: availHeight },
    };
    field<HTMLTextAreaElement>('question').value = '';
    void chrome.storage.local.set({ termsAccepted: true });
    void chrome.runtime.sendMessage(order).then((id) => opened(String(id)));
  });
}
