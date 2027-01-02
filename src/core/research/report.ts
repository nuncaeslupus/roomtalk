/** The complete report: every section of the document, with the look of research-buddy. It opens anywhere and asks nothing from the network. */
import MarkdownIt from 'markdown-it';
import { lettersOf } from '../formulas.ts';
import { safeMarkdown } from '../safe-markdown.ts';
import { tidyMarkdown } from '../tidy-markdown.ts';
import { fill, ROOM_TEXTS, type RoomLanguage } from '../languages/index.ts';
import { REPORT_SCRIPT, REPORT_STYLE } from './framework.ts';
import type { Research, Rule } from './research.ts';
import { withoutFramework } from './source.ts';

export interface ReportPart {
  id: string;
  /** As the source calls it, whatever the language. */
  name: string;
  /** As HTML, like the rest. */
  title: string;
  body: string;
  contents: { id: string; title: string; level: number }[];
}

/** The parts of the notes of a topic. Inside of them there can be headings of their own. */
const FIELDS = new Set(['Objective / key question.', 'Finding.', 'Prior context.', 'Pre-registration.', 'Hypothesis resolution.', 'Results.', 'Sources consulted.', 'Decisions adopted.', 'Rejected claims.', 'Model and mode of each one.', 'Second-opinion evaluation.', 'Cross-section impact.', 'Compliance validation.']);

/** What the source says to who edits it, and not to who reads it. */
const NOT_FOR_READERS = /^(\*\*(Block format|Supersession mechanics)|Specific venues per tier|Methodology rules specific|Pending topics in priority|Living status board|Each entry: |Newest first\. |Chronological narrative|One subsection per|All sources cited|Rules adopted during research|Permanent record of|\*\*(Status lifecycle|Force keywords))/;

/** Other words of the source for something that already has a text. */
const SAME: Record<string, string> = {
  'Project initialization': 'Project initialized', 'Project initialized.': 'Project initialized', 'Project setup completed in session zero.': 'Project initialized',
  'Structure defined; tiers, queue, and rules populated.': 'Domain, tiers, rules, sections and the first topics were set up.',
  'Objective / Key Question': 'Question', 'Decision / Finding': 'Finding', Outcome: 'Finding', 'Not given.': 'None.',
  'Directions of the user': 'Change that you asked for', 'Deliverable synthesis': 'Deliverable Synthesis', 'PASS (checked by Roomtalk).': 'PASS',
};
/** The labels that Roomtalk or the lead write inside a line, in the parts where they are. */
const LABELS: Record<string, RegExp> = {
  'Adopted Rules': /(?<=(?:VALIDATED|PROPOSED|SUPERSEDED) )(?:MUST NOT|MUST|SHOULD NOT|SHOULD|MAY)(?=\.$)/g,
  'Discarded Alternatives': /\b(?:Rationale|Rejected in|Superseded by):/g,
  'Reasoning Journey': /^The user said:/g,
  Changelog: /^(?:Rules adopted|Alternatives discarded|Sources added|Compliance validation):/g,
};
/** Only in capitals: they are the marks of the method, and the chatbots write them in any language. */
const STATUS = /\b(?:VALIDATED|PROPOSED|REJECTED|SUPERSEDED)\b/g;

const cell = (text: string): string => text.replace(/\n+/g, ' ').replace(/(?<!\\)\|/g, '\\|');

function stateOf(research: Research, say: (text: string) => string): string {
  const { project, findings, queue, changes } = research;
  const table = (rows: string[][], titles: string[]): string => [titles, titles.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
  const last = changes.at(-1);
  return [
    `### ${say('Goal')}`, project.goal || research.title,
    `### ${say('What was found')}`,
    findings.length ? table(findings.map((item) => [`[${item.id}](#${item.id.toLowerCase()})`, cell(item.topic), cell(item.finding)]), ['ID', say('Topic'), say('Finding')]) : say('Nothing yet.'),
    `### ${say('What is left')}`,
    queue.length ? table(queue.map((item) => [item.id, cell(item.topic), cell(item.question)]), ['ID', say('Topic'), say('Question')]) : say('Nothing: every topic is researched.'),
    ...(last?.summary ? [`### ${say('Last change')} (v${last.version})`, last.summary.replace(/^#{1,3}(?=\s)/gm, '####')] : []),
  ].join('\n\n');
}

export function reportParts(research: Research, source: string, language: RoomLanguage, formulas?: 'math' | 'letters'): ReportPart[] {
  const texts: Record<string, string> = ROOM_TEXTS[language].report;
  /** The source is always in English, for the chatbots. Who reads the report gets its words in the language of the room. */
  const say = (text: string): string => {
    const key = language !== 'en' && Object.hasOwn(SAME, text) ? SAME[text]! : text;
    return Object.hasOwn(texts, key) ? texts[key]! : text;
  };
  /** The words of the method inside a line: the whole line, a label or a mark. */
  const sayInside = (part: string, text: string): string => {
    const whole = say(text.trim());
    if (whole !== text.trim()) return text.replace(text.trim(), () => whole);
    return text.replace(/(?<=^Compliance validation: )(?:(\d+) open|PASS)$/, (word, number?: string) => (number ? fill(say('{number} open'), { number }) : say(word)))
      .replace(LABELS[part] ?? STATUS, say).replace(STATUS, say);
  };
  const sayHeading = (text: string): string =>
    /^v[\d.]+: /.test(text) ? text.replace(/(?<=^v[\d.]+: )(?:(Q-\d+) researched|.+?)(?= — [\d-]+$)/, (title, topic?: string) => (topic ? fill(say('{topic} researched'), { topic }) : say(title))) : say(text);
  const markdown = safeMarkdown(formulas);
  const { escapeHtml } = markdown.utils;
  const { rules } = markdown.renderer;
  const sources = (rule: Rule): string => ([['Tier 1:', rule.tier1], ['Tier 2:', rule.tier2]] as const)
    .filter(([, items]) => items.length).map(([name, items]) => `<br>${say(name)} ${items.map((item) => markdown.renderInline(item)).join('; ')}`).join('');
  const fence = rules.fence!;
  rules.fence = (all, index, options, env, self) => {
    const rule = all[index]!.info.trim() === 'yaml rule' && research.rules.find((item) => item.id === /^id: (.+)$/m.exec(all[index]!.content)?.[1]);
    return rule ? `<p class="rt-rule">${rule.id} · ${say(rule.supersededBy ? 'SUPERSEDED' : rule.status)} · ${say(rule.force)} · v${rule.version}${sources(rule)}</p>\n` : fence(all, index, options, env, self);
  };

  let headings = 0;
  const draw = (id: string, name: string, text: string): ReportPart => {
    const tokens = markdown.parse(tidyMarkdown(text), {});
    const contents: ReportPart['contents'] = [];
    // The names of our own fields start their line, in bold.
    tokens.forEach(({ type, children }, index) => {
      if (type !== 'inline' || children?.[1]?.type !== 'strong_open' || !children[2]) return;
      if (FIELDS.has(children[2].content)) tokens[index - 1]!.attrJoin('class', 'rt-field');
    });
    tokens.forEach(({ type, children }, index) => {
      if (type !== 'inline' || tokens[index - 1]?.type === 'heading_open') return;
      for (const child of children ?? []) if (child.type === 'text') child.content = sayInside(name, child.content);
    });
    tokens.forEach((token, index) => {
      const inline = tokens[index + 1];
      if (token.type === 'paragraph_open' && inline) {
        // The places that our links go to. Nothing that a chatbot wrote can look like this: its "<" is escaped.
        const place = /^<a id="((?:q|r|da)-\d+)"><\/a>$/.exec(inline.content)?.[1];
        if (!place) return;
        Object.assign(inline, { type: 'html_block', content: `<a id="${place}"></a>\n`, children: null });
        token.hidden = tokens[index + 2]!.hidden = true;
      }
      if (token.type !== 'heading_open' || !inline) return;
      const level = Number(token.tag.slice(1));
      token.attrSet('id', `h-${++headings}`);
      const title = sayHeading(inline.content);
      if (title !== inline.content) Object.assign(inline.children![0]!, { content: title });
      if (level === 3) contents.push({ id: `h-${headings}`, title: escapeHtml(lettersOf(title).replace(/[*_`]/g, '')), level });
    });
    return { id, name, title: escapeHtml(say(name)), body: markdown.renderer.render(tokens, markdown.options, {}), contents };
  };

  /** Whoever reads looks for the sources of a topic, in the order of the topics, and not for those of a version. */
  const byTopic = (text: string): string => {
    const names = { start: 'Start', user: 'Change that you asked for', synthesis: 'Conclusions' };
    const [, ...groups] = text.split(/^(?=### v)/m);
    return groups.length ? groups.reverse().map((group) => group.replace(/^### v(\S+).*$/m, (line, version: string) => {
      const number = research.findings.findIndex((item) => item.version === version);
      const kind = research.changes.find((item) => item.version === version)?.kind;
      return number >= 0 ? `### ${say('Topic')} ${number + 1}: ${research.findings[number]!.topic}` : kind && kind !== 'topic' ? `### ${say(names[kind])}` : line;
    })).join('\n') : text;
  };

  const parts = [draw('state', 'Current State', stateOf(research, say))];
  let inCode = false;
  let current: { name: string; lines: string[] } | null = null;
  const sections: { name: string; lines: string[] }[] = [];
  for (const line of withoutFramework(source).split('\n')) {
    if (/^(```|~~~)/.test(line)) inCode = !inCode;
    const name = inCode ? undefined : /^## (.+)$/.exec(line)?.[1];
    if (name) sections.push((current = { name, lines: [] }));
    else if (inCode || !(/^<!-- (@|Filled).*-->$/.test(line) || line === '---' || NOT_FOR_READERS.test(line))) current?.lines.push(line === 'Nothing yet.' ? say(line) : line);
  }
  const drawn = sections.map(({ name, lines }, index) => ({ name, part: draw(`part-${index + 1}`, name, (name === 'References' ? byTopic : String)(lines.join('\n').replace(/<!--\n(AGENT|Example)[\s\S]*?-->/g, ''))) }));
  // The conclusions first, once there are some.
  const end = drawn.filter(({ name }) => name === 'Deliverable Synthesis');
  if (research.synthesis) parts.push(...end.map(({ part }) => part));
  // A section that nobody filled says nothing to who reads the end result.
  const isEmpty = ({ name }: { name: string }): boolean => Boolean(research.synthesis) && research.sections.some((item) => item.name === name && !item.texts.length);
  return [...parts, ...drawn.filter((item) => !end.includes(item) && !isEmpty(item)).map(({ part }) => part)];
}

/** The notes of each topic by themselves: together they are the longest part by far. */
export function topicParts({ name, body }: ReportPart): ReportPart[] {
  return body.split(/(?=<a id="q-\d+"><\/a>)/).flatMap((text) => {
    const [heading, id, title] = /<h3[^>]*>(Q-\d+): (.*?)(?: \([\d-]+\))?<\/h3>/.exec(text) ?? [];
    return heading ? [{ id: id!, name, title: title!, body: text.replace(heading, ''), contents: [] }] : [];
  });
}

export function reportOf(research: Research, source: string, language: RoomLanguage): string {
  const { escapeHtml } = new MarkdownIt().utils;
  const parts = reportParts(research, source, language);
  const title = escapeHtml(research.title);
  const active = (index: number): string => (index ? '' : ' active');
  const script = REPORT_SCRIPT.replace(/\/\*TABS_INJECT\*\/[\s\S]*?\/\*END_INJECT\*\//, () => JSON.stringify(parts.map(({ id }) => id)));
  return `<!DOCTYPE html>
<html lang="${language}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'">
<title>${title} — v${research.version}</title>
<style>
${REPORT_STYLE}
.rt-rule { font-size: 0.85em; color: var(--text3); }
.rt-field > strong:first-child { display: block; margin: 1.6em 0 0.5em; padding-bottom: 0.3em; border-bottom: 1px solid currentColor; font-size: 1.15em; }
</style>
</head>
<body>
<div id="tab-bar">
<button id="menu-toggle" aria-label="Menu">☰</button>
<div id="tab-scroll-wrap"><div id="tab-scroll">
${parts.map((part, index) => `<button class="tab-btn${active(index)}" data-tab="${part.id}">${part.title}</button>`).join('\n')}
</div></div>
<button id="theme-toggle" aria-label="Theme">☾</button>
</div>
<div id="layout">
<div id="sidebar">
<div class="sidebar-hdr">${title}<span>v${research.version} · ${research.date}</span></div>
${parts.map((part, index) => `<nav class="tab-nav${active(index)}" data-for="${part.id}">
<a href="#tab-hdr-${part.id}">${index + 1}. ${part.title}</a>
${part.contents.map((item) => `<a href="#${item.id}" class="sub">${item.title}</a>`).join('\n')}
</nav>`).join('\n')}
</div>
<div id="main">
${parts.map((part, index) => `<div id="tab-${part.id}" class="tab-content${active(index)}">
<div class="content">
<h1 id="tab-hdr-${part.id}">${index + 1}. ${part.title}</h1>
${part.body}</div></div>`).join('\n')}
</div>
</div>
<script>
${script}
</script>
</body>
</html>
`;
}
