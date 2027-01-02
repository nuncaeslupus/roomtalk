/** The progress of a research as a short document, to follow it from a phone. It becomes a Google document. */
import { nameOf } from '../../shared/chatbots.ts';
import { fill, ROOM_TEXTS } from '../languages/index.ts';
import type { Room } from '../room.ts';
import { roomTitle } from '../title.ts';
import { progressOf, type PhaseName, type State } from './progress.ts';

const PHASES = { intake: 'phaseIntake', plan: 'phasePlan', brief: 'phaseBrief', together: 'phaseTogether', review: 'phaseReview', end: 'phaseEnd' } as const satisfies Record<Exclude<PhaseName, 'direct'>, string>;
const MARK: Record<State, string> = { done: '✅', active: '⏳', held: '⏸️', left: '⬜' };
const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const spanOf = (minutes: number): string => (minutes < 90 ? `${minutes} min` : `${Math.round(minutes / 60)} h`);

export interface ProgressFile {
  name: string;
  html: string;
}

export function progressFile(room: Room, now = new Date()): ProgressFile {
  const say = ROOM_TEXTS[room.language];
  const { stages: all, current: active, extra, total, percent, minutesLeft } = progressOf(room);
  // The lead writes down what the user said: for somebody far away, the next stage starts.
  const stages = all.filter(({ id }) => !id.startsWith('direct-'));
  const current = active && (stages.includes(active) ? active : stages.find(({ state }) => state !== 'done'));
  const placeOf = (id: string, number: number): string => (id === 'plan' ? say.start : id.startsWith('end') ? say.end : fill(say.topic, { n: number, all: total }));
  const place = current ? placeOf(current.id, current.number) : '';
  const isYours = room.pauseReason === 'questions' || room.pauseReason === 'review';
  const status = room.status === 'done' ? say.done : room.status === 'stopped' ? say.stopped : room.status === 'paused' ? (isYours ? say.yours : say.paused) : place;
  const when = new Intl.DateTimeFormat(room.language, { weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(now);
  const phaseText = (name: PhaseName, who: string[]): string => `${new Intl.ListFormat(room.language).format(who)} ${name === 'direct' ? '' : say[PHASES[name]]}`;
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
    html: `<html><head><meta charset="utf-8"></head><body><h1>${escape(roomTitle(room))}</h1><h2>${bar} ${percent} %</h2><p><b>${escape(status)}</b>${minutesLeft === null ? '' : `. ${escape(fill(minutesLeft < 90 ? say.leftMinutes : say.leftHours, { time: spanOf(minutesLeft) }))}`}</p><p>${say.updated}: ${escape(when)}</p>${lines.join('')}${extra.length ? `<p><i>${say.extra}: ${escape(extra.map(({ topic }) => topic).join('; '))}</i></p>` : ''}<p><i>${say.note}</i></p></body></html>`,
  };
}
