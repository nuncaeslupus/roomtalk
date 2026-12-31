import { NO_MAXIMUM } from '../core/room.ts';
import { t } from '../shared/i18n.ts';

const COUNTS = [1, 3, 5, 8, 12, NO_MAXIMUM];

/** How many topics a research can have, in a select box. */
export const topicChoices = (chosen: number, least = 1): HTMLOptionElement[] =>
  [...new Set([...COUNTS, chosen, least])].filter((count) => count >= least).sort((a, b) => a - b)
    .map((count) => new Option(count === NO_MAXIMUM ? t('noMaximum') : String(count), String(count), count === chosen, count === chosen));
