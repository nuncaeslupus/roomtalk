/** The progress of a research as a short document, to follow it from a phone. It becomes a Google document. */
import { nameOf } from '../../shared/chatbots.ts';
import type { RoomLanguage } from '../code.ts';
import type { Room } from '../room.ts';
import { roomTitle } from '../title.ts';
import { progressOf, type PhaseName, type State } from './progress.ts';

const TEXTS = {
  en: {
    topic: (n: number, all: number) => `Topic ${n} of ${all}`, start: 'Preparation', end: 'Conclusions', done: 'Finished', stopped: 'Stopped', paused: 'Paused: open Roomtalk on your computer',
    yours: 'It waits for your answer in Roomtalk', updated: 'Last step', left: (time: string) => `About ${time} left`, found: 'Found', extra: 'Proposed, over your maximum of topics',
    note: 'Roomtalk writes this document again after each step. What you change here is lost.',
    phases: { intake: 'asks you its questions', plan: 'plans the topics', brief: 'prepares the topic', together: 'research at the same time', review: 'compares and decides', end: 'writes the conclusions' },
  },
  es: {
    topic: (n: number, all: number) => `Tema ${n} de ${all}`, start: 'Preparación', end: 'Conclusiones', done: 'Terminada', stopped: 'Parada', paused: 'En pausa: abre Roomtalk en tu ordenador',
    yours: 'Espera tu respuesta en Roomtalk', updated: 'Último paso', left: (time: string) => `Quedan ${time.endsWith('h') ? 'unas' : 'unos'} ${time}`, found: 'Resultado', extra: 'Propuestos, por encima de tu máximo de temas',
    note: 'Roomtalk vuelve a escribir este documento en cada paso. Lo que cambies aquí se pierde.',
    phases: { intake: 'te hace sus preguntas', plan: 'elige los temas', brief: 'prepara el tema', together: 'investigan a la vez', review: 'compara y decide', end: 'escribe las conclusiones' },
  },
} satisfies Record<RoomLanguage, object>;

const MARK: Record<State, string> = { done: '✅', active: '⏳', held: '⏸️', left: '⬜' };
const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const spanOf = (minutes: number): string => (minutes < 90 ? `${minutes} min` : `${Math.round(minutes / 60)} h`);

export interface ProgressFile {
  name: string;
  html: string;
}

export function progressFile(room: Room, now = new Date()): ProgressFile {
  const say = TEXTS[room.language];
  const { stages, current, extra, total, percent, minutesLeft } = progressOf(room);
  const placeOf = (id: string, number: number): string => (id === 'plan' ? say.start : id === 'end' ? say.end : say.topic(number, total));
  const place = current ? placeOf(current.id, current.number) : '';
  const isYours = room.pauseReason === 'questions' || room.pauseReason === 'review';
  const status = room.status === 'done' ? say.done : room.status === 'stopped' ? say.stopped : room.status === 'paused' ? (isYours ? say.yours : say.paused) : place;
  const when = new Intl.DateTimeFormat(room.language, { weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(now);
  const phaseText = (name: PhaseName, who: string[]): string => `${new Intl.ListFormat(room.language).format(who)} ${say.phases[name]}`;
  const lines = stages.map(({ id, number, topic, state, phases }) => {
    const title = `${state === 'left' && id === current?.id ? MARK.active : MARK[state]} <b>${escape(placeOf(id, number))}</b>${topic ? `: ${escape(topic.topic)}` : ''}`;
    const finding = topic && 'finding' in topic ? String(topic.finding) : '';
    const inside = state === 'done' || (id !== current?.id)
      ? finding && `<p>${say.found}: ${escape(finding.slice(0, 600))}</p>`
      : `<ul>${phases.map((phase) => `<li>${MARK[phase.state]} ${escape(phaseText(phase.name, phase.tasks.filter((task) => !task.isOut).map(({ chatbot }) => nameOf(chatbot))))}</li>`).join('')}</ul>`;
    return `<p>${title}</p>${inside || ''}`;
  });
  const bar = '█'.repeat(Math.round(percent / 5)) + '░'.repeat(20 - Math.round(percent / 5));
  return {
    // The list of files in the phone says it all already.
    name: `${percent} % · ${status === say.paused ? '⏸️' : status} · ${roomTitle(room)}`.slice(0, 150),
    html: `<html><head><meta charset="utf-8"></head><body><h1>${escape(roomTitle(room))}</h1><h2>${bar} ${percent} %</h2><p><b>${escape(status)}</b>${minutesLeft === null ? '' : `. ${escape(say.left(spanOf(minutesLeft)))}`}</p><p>${say.updated}: ${escape(when)}</p>${lines.join('')}${extra.length ? `<p><i>${say.extra}: ${escape(extra.map(({ topic }) => topic).join('; '))}</i></p>` : ''}<p><i>${say.note}</i></p></body></html>`,
  };
}
