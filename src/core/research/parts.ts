/** The parts of a long answer of the lead, in the order in which it writes them: they say how far it is. */
import type { MessageKey } from '../../shared/i18n.ts';
import type { PhaseName } from './progress.ts';
import { readSections } from './sections.ts';

const PARTS: Partial<Record<PhaseName, [section: string, text: MessageKey][]>> = {
  brief: [['PREFLIGHT', 'partPreflight'], ['HYPOTHESES', 'partHypotheses'], ['BRIEF', 'partBrief']],
  review: [['FINDING', 'partFinding'], ['SOURCES', 'partSources'], ['OPINIONS', 'partOpinions'], ['SECTIONS', 'partSections'], ['QUEUE', 'partQueue']],
};

export const partsOf = (phase: PhaseName): [section: string, text: MessageKey][] => PARTS[phase] ?? [];

/** How many are complete in an answer that is still being written: the last one that started is not. */
export function answersDone(phase: PhaseName, text: string): number {
  const started = [...readSections(text).keys()];
  const at = partsOf(phase).findLastIndex(([section]) => started.includes(section));
  if (at < 0) return 0;
  return started.at(-1) === partsOf(phase)[at]![0] ? at : at + 1;
}
