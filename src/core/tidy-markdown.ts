/** Chatbots write tables that Markdown does not understand: here they become what the reader expects. */

import { withoutBars } from '../shared/bars.ts';
import { eachFormula } from './formulas.ts';

const RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const cells = (line: string): number => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).length;
/** "(g/kg | g/m³)" is one cell. */
const joinInside = (line: string): string => line.replace(/\([^()]*\)/g, (inside) => inside.replace(/(?<!\\)\|/g, '\\|'));

/** Without as many columns in its rule as in its title, a table is not drawn at all. */
function mendTable(lines: string[], at: number): void {
  const wanted = cells(lines[at]!);
  const ruled = cells(lines[at + 1]!);
  const fits = (line: string): string => (cells(line) > ruled && cells(joinInside(line)) === ruled ? joinInside(line) : line);
  const rows: number[] = [];
  for (let row = at + 2; lines[row]?.includes('|'); row++) rows.push(row);
  const columns = Math.max(wanted, ...rows.map((row) => cells(lines[row]!)));
  const isJoined = [at, ...rows].every((row) => cells(fits(lines[row]!)) <= ruled);
  if (isJoined) for (const row of [at, ...rows]) lines[row] = fits(lines[row]!);
  if (cells(lines[at]!) === ruled && isJoined) return;
  lines[at] = `${lines[at]!.trim().replace(/^\|?/, '|').replace(/(?<!\\)\|?$/, '|')}${' |'.repeat(columns - wanted)}`;
  lines[at + 1] = `|${' --- |'.repeat(columns)}`;
}

export function tidyMarkdown(text: string): string {
  const lines = text.split('\n');
  const isOutsideCode: boolean[] = [];
  let fence = '';
  lines.forEach((line, at) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark && (!fence || mark.startsWith(fence))) fence = fence ? '' : mark;
    isOutsideCode[at] = !mark && !fence;
    // A bar inside a formula would end the cell of a table.
    if (isOutsideCode[at] && line.includes('|')) lines[at] = eachFormula(line, (tex, all) => all.replace(tex, () => withoutBars(tex)));
  });
  for (let at = 1; at < lines.length; at++)
    if (isOutsideCode[at] && lines[at]!.includes('|') && RULE.test(lines[at]!) && lines[at - 1]!.includes('|')) mendTable(lines, at - 1);
  return lines.join('\n');
}
