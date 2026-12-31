/** The method of research-buddy, in its own words. Only what the extension does by itself is left out: files, versions, names and validation. */
import buddy from './research-buddy.json' with { type: 'json' };

const LINES = buddy.starter.split('\n');

/** The text below a heading, up to the next heading of its level or the end of its block. */
function under(heading: string): string {
  const start = LINES.indexOf(`### ${heading}`);
  if (start < 0) throw new Error(`research-buddy has no "${heading}"`);
  const length = LINES.slice(start + 1).findIndex((line) => /^(### |<!-- @end)/.test(line));
  return LINES.slice(start + 1, start + 1 + length).join('\n').trim();
}

/** Links to places of the file, and shortcuts for who has a command line, mean nothing in a chat. */
const forChat = (text: string): string =>
  text.replace(/\[([^\]]+)\]\(#[^)]+\)/g, '$1').replace(/\s*\(Shortcut: [^)]*\)/g, '').replace(/<!-- (@[\w-]+) -->/g, '$1');

/** Failures that a chatbot can commit here. Those of files, and those that a script finds, are checked by the extension. */
const failures = under('Common failure modes').split('\n')
  .filter((line) => /^- `\[(semantic|hybrid)\]`/.test(line) && !/clean view|Pausing for confirmation|plain-text references|Forward-linking|appended, first-person/.test(line))
  .map((line) => line.replace(/^- `\[\w+\]` /, '- '));

export const FRAMEWORK = forChat(`# Framework of research-buddy ${buddy.version}

This framework was written for a chatbot that keeps the research in one file. Here a program, Roomtalk, keeps that file: it takes the parts of your answers and does by itself the names (Q-001, R-1, DA-1), versions, dates, anchors, changelog, links and mechanical validation, and it carries the brief and the answers between chatbots. So where the framework speaks of writing the file, write the part of your answer that is asked for. Where it says @brief-start, write the part RT-BRIEF. Everything else holds.

## Source tiers

${under('Source tiers (categories)')}

## Status of claims and rules

PROPOSED: a single Tier-1 source, or only Tier-2 or Discovery support. VALIDATED: at least 2 independent Tier-1 sources and no Tier-1 contradiction. REJECTED: Tier-1 contradicts it, or is silent where the metric you registered counted silence as falsification. SUPERSEDED: a newer rule replaces it. Force is separate from status: MUST, MUST NOT, SHOULD, SHOULD NOT or MAY.

## Queue rules

${under('Queue rules')}

## Second-opinion brief

${under('Second-opinion brief template')}

## Synthesis matrix

${under('Synthesis matrix').replace(/The matrix lives in .*/, 'Write the matrix in the part RT-NOTES.')}

## Common failure modes

${failures.join('\n')}`);

export const BUDDY_VERSION = buddy.version;
export const STARTER = buddy.starter;
export const REPORT_STYLE = buddy.style;
export const REPORT_SCRIPT = buddy.script;
