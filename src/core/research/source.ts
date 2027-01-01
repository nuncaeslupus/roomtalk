/** The research as a source file of research-buddy: the complete record, that its own tools can validate, build and go on with. */
import type { RoomLanguage } from '../languages/index.ts';
import { BUDDY_VERSION, STARTER } from './framework.ts';
import type { Change, Finding, Research, Rule } from './research.ts';

const cell = (text: string): string => text.replace(/\s*\n\s*/g, ' ').replace(/(?<!\\)\|/g, '\\|').trim();
const row = (...cells: string[]): string => `| ${cells.map(cell).join(' | ')} |`;
const quoted = (text: string): string => JSON.stringify(text.replace(/\s+/g, ' ').trim());
const anchorOf = (id: string): string => id.toLowerCase();

export const slug = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '') || 'research';

export const sourceName = (research: Research): string => `${slug(research.title)}_v${research.version}-source.md`;

/** Changes only what is outside code. */
function outsideCode(text: string, change: (line: string) => string): string {
  let inCode = false;
  return text.split('\n').map((line) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inCode = !inCode;
      // Ours are the only ones with this name.
      return line.replace('yaml rule', 'yaml');
    }
    // Nothing in the code of a chatbot can look like a mark of the document.
    return inCode ? line.replaceAll('<!-- @', '<!- @') : line.split(/(`[^`\n]+`)/).map((part, index) => (index % 2 ? part : change(part))).join('');
  }).join('\n') + (inCode ? '\n```' : '');
}

/**
 * The text of a chatbot, inside the document: its headings go below ours, it has no HTML of its own,
 * pictures are links, and each name of a rule, topic or alternative that exists is a link to it.
 */
function written(text: string, known: Set<string>): string {
  return outsideCode(text, (part) =>
    part
      .replace(/^#{1,3}(?=\s)/, '####')
      .replace(/<(?=[!/a-z])/gi, '&lt;')
      .replace(/!\[([^\]]*)\]\((https?:[^)\s]+)[^)]*\)/g, (_, name: string, url: string) => `[${name || url}](${url})`)
      .replace(/\[([^\]]+)\]\(#[^)]*\)/g, '$1')
      .replace(/(?<![\w[/#-])(Q-\d{3,}|R-\d+|DA-\d+)(?![\w\]-])/g, (id: string) => (known.has(id) ? `[${id}](#${anchorOf(id)})` : id)));
}

function ruleBlock(rule: Rule, text: (value: string) => string): string {
  const sources = (name: string, items: string[]): string => (items.length ? `  ${name}:\n${items.map((item) => `    - ${quoted(item)}`).join('\n')}` : `  ${name}: []`);
  return `<!-- @rule: ${rule.id} -->
<a id="${anchorOf(rule.id)}"></a>

\`\`\`yaml rule
id: ${rule.id}
status: ${rule.supersededBy ? 'SUPERSEDED' : rule.status}
force: ${rule.force}
tags: [${rule.tags.map(quoted).join(', ')}]
adopted_in: "v${rule.version}"
last_verified: "${rule.date}"
evidence:
${sources('tier1', rule.tier1)}
${sources('tier2', rule.tier2)}${rule.supersedes.length ? `\nsupersedes: [${rule.supersedes.join(', ')}]` : ''}${rule.supersededBy ? `\nsuperseded_by: ${rule.supersededBy}` : ''}
\`\`\`

**${rule.id}${rule.tags.map((tag) => ` \\[${tag}\\]`).join('')} ${rule.supersededBy ? 'SUPERSEDED' : rule.status} ${rule.force}.** ${text(rule.text)}`;
}

function sessionBlock(finding: Finding, change: Change, text: (value: string) => string): string {
  const links = (ids: string[]): string => (ids.length ? ids.map((id) => `[${id}](#${anchorOf(id)})`).join(', ') : 'None.');
  const part = (name: string, value: string): string => `**${name}.**\n\n${value ? text(value) : 'None.'}`;
  return `<!-- @session: ${finding.id} -->
<a id="${anchorOf(finding.id)}"></a>

### ${finding.id}: ${finding.topic.replace(/—/g, '-').replace(/\n/g, ' ')} (${finding.date})

**Objective / key question.** ${text(finding.question)}

**Finding.** ${text(finding.finding)}

${part('Prior context', finding.preflight)}

${part('Pre-registration', finding.registered)}

${part('Hypothesis resolution', finding.resolved)}

${part('Results', finding.notes)}

${part('Sources consulted', finding.sources)}

**Decisions adopted.** ${links(change.rules)}

**Rejected claims.** ${links(change.discarded)}

${finding.modes && `${part('Model and mode of each second opinion', finding.modes)}\n\n`}${part('Second-opinion evaluation', finding.opinions)}

${part('Cross-section impact', finding.impact)}

**Compliance validation.** ${change.problems.length ? `Open after asking for corrections:\n\n${change.problems.map((item) => `- ${text(item)}`).join('\n')}` : 'PASS (checked by Roomtalk).'}`;
}

/** Puts text in a section of the starter, right before its end, or in the place of all that follows `from`. */
function fill(source: string, anchor: string, text: string, from?: string): string {
  const start = source.lastIndexOf(`<!-- @anchor: ${anchor} -->`);
  const end = source.indexOf(`<!-- @end: ${anchor} -->`, start);
  if (start < 0 || end < 0) throw new Error(`research-buddy has no section ${anchor}`);
  const cut = from ? source.indexOf(from, start) : end;
  if (cut < 0 || cut > end) throw new Error(`research-buddy changed its section ${anchor}`);
  return `${source.slice(0, cut).trimEnd()}\n\n${text.trim()}\n\n${source.slice(end)}`.replace(/\n{3,}(?=<!-- @end)/, '\n\n');
}

const LABELS: Record<RoomLanguage, string> = {
  ca: 'Català', de: 'Deutsch', en: 'English', es: 'Español', fr: 'Français', hi: 'हिन्दी', id: 'Bahasa Indonesia', it: 'Italiano', ja: '日本語', ko: '한국어', nl: 'Nederlands',
  pl: 'Polski', pt: 'Português', 'pt-BR': 'Português (Brasil)', tr: 'Türkçe', uk: 'Українська', vi: 'Tiếng Việt', 'zh-CN': '简体中文', 'zh-TW': '繁體中文',
};

export function sourceOf(research: Research, language: RoomLanguage): string {
  const { project, findings, rules, discarded, changes, sections } = research;
  const known = new Set([...findings, ...rules, ...discarded].map(({ id }) => id));
  const text = (value: string): string => written(value, known).trim();
  const open = research.queue.length > 0 || !research.synthesis;

  const front = `---
doc_format_version: 2
research_buddy_version: "${BUDDY_VERSION}"
agent_state: ${open ? 'ready' : 'complete'}
version: "${research.version}"
date: "${research.date}"
file_name: "${slug(research.title)}"
title: ${quoted(research.title)}
subtitle: null
language:
  code: ${language}
  label: ${LABELS[language]}
project:
  domain: ${quoted(project.domain || research.title)}
  deliverable_type: ${quoted(project.deliverable || 'document')}
  final_goal: ${quoted(project.goal || research.title)}
  timing: ${quoted(project.timing || 'none')}
  validation_gate: ${quoted(project.gate || 'at least 2 independent Tier-1 sources and no Tier-1 contradiction')}
  source_tiers:
    tier_1: ${quoted(project.tier1 || 'not defined')}
    tier_2: ${quoted(project.tier2 || 'not defined')}
    discovery: ${quoted(project.discovery || 'not defined')}
  domain_rules: ${quoted(project.rules || 'none')}
ui_strings:
  status_open: OPEN
  status_done: "✦ Researched"
  status_wip: "IN PROGRESS"
---`;
  let source = front + STARTER.slice(STARTER.indexOf('\n---\n', 4) + 4);
  source = source.replace('# {{title}} — Research Document', () => `# ${text(research.title)} — Research Document`)
    .replace('**Version:** {{version}} · **Updated:** {{date}}', `**Version:** ${research.version} · **Updated:** ${research.date}`);

  const or = (value: string): string => (value ? text(value).replace(/\n(?=\S)/g, '\n  ') : 'Not given.');
  source = fill(source, 'project.tiers', `- **Tier 1:** ${or(project.tier1)}
- **Tier 2:** ${or(project.tier2)}
- **Discovery:** ${or(project.discovery)}
- **Never:** Anonymous content, AI-generated overviews without human authorship, unverifiable PDFs, sources without traceable authorship.`, '- **Tier 1:**');
  source = fill(source, 'project.rules', or(project.rules), '{{project.domain_rules}}');
  source = source.replace(/- \*\*Domain:\*\* \{\{project\.domain\}\}[\s\S]*?\{\{project\.validation_gate\}\}/, () => `- **Domain:** ${or(project.domain)}
- **Deliverable type:** ${or(project.deliverable)}
- **Final goal:** ${or(project.goal)}
- **Timing:** ${or(project.timing)}
- **Validation gate:** ${or(project.gate)}
- **Assumptions:** ${or(project.assumptions)}

#### Request of the user

${text(research.request)}${research.questions ? `\n\n#### Questions before the start\n\n${text(research.questions)}\n\n**Answer of the user.** ${research.answers ? text(research.answers) : 'Left to the lead.'}` : ''}`);

  const names = new Set<string>();
  const own = sections.map(({ name, purpose, texts }) => {
    let id = `section.${slug(name)}`;
    while (names.has(id)) id += '-2';
    names.add(id);
    const heading = name.replace(/\s*—\s*/g, ': ').replace(/[<>]/g, '');
    return `<!-- @anchor: ${id} -->\n## ${heading}\n\n${purpose ? `*${text(purpose)}*\n\n` : ''}${texts.map(text).join('\n\n') || 'Nothing yet.'}\n\n<!-- @end: ${id} -->\n\n---\n`;
  });
  source = source.replace('<!-- @anchor: queue -->\n## Open', () => `${own.join('\n')}${own.length ? '\n' : ''}<!-- @anchor: queue -->\n## Open`);
  source = fill(source, 'queue', ['| ID | Topic | Objective / Key Question |', '|----|-------|--------------------------|', ...research.queue.map((item) => row(item.id, text(item.topic), text(item.question)))].join('\n'), '| ID | Topic |');
  source = fill(source, 'tracker', ['| ID | Topic | Decision / Finding | Version |', '|----|-------|--------------------|---------|',
    row('T-000', 'Project initialization', 'Structure defined; tiers, queue, and rules populated.', 'v1.0'),
    ...findings.map((item) => row(item.id, text(item.topic), text(item.finding), `v${item.version}`))].join('\n'), '| ID | Topic |');
  source = fill(source, 'rules', rules.map((rule) => ruleBlock(rule, text)).join('\n\n'));
  source = fill(source, 'discarded', discarded.map(({ id, text: said, version }) => `<!-- @da: ${id} -->\n<a id="${anchorOf(id)}"></a>\n\n**${id}.** ${text(said)} Rejected in: v${version}. Superseded by: —.`).join('\n\n'));
  source = fill(source, 'sessions', findings.map((item) => sessionBlock(item, changes.find((change) => change.version === item.version)!, text)).join('\n\n'));
  source = fill(source, 'journey', changes.map(({ version, date, kind, journey, summary, said }) =>
    `**v${version} — ${date}.** ${text(journey || summary || (kind === 'synthesis' ? 'The findings were compiled into the deliverable.' : 'Project initialized.'))}${said ? `\n\nThe user said: ${text(said)}` : ''}`).join('\n\n'), '**v1.0 — {{date}}.**');
  const newest = changes.toReversed();
  source = fill(source, 'references', newest.filter(({ references, version }) => references.length || version === '1.0').map(({ version, date, references }) =>
    `### v${version} — ${date}\n\n${references.map((item) => `- ${text(item).replace(/\n/g, '\n  ')}`).join('\n') || '- Project setup completed in session zero.'}`).join('\n\n'), '### v1.0 — {{date}}');
  source = fill(source, 'changelog', newest.map((change) => {
    const links = (name: string, ids: string[]): string => (ids.length ? `\n- ${name}: ${ids.map((id) => `[${id}](#${anchorOf(id)})`).join(', ')}` : '');
    const title = { start: 'Project initialized', topic: `${change.topic} researched`, user: 'Directions of the user', synthesis: 'Deliverable synthesis' }[change.kind];
    return `### v${change.version}: ${title} — ${change.date}\n\n${text(change.summary || (change.kind === 'start' ? 'Domain, tiers, rules, sections and the first topics were set up.' : 'No summary.'))}${change.reply ? `\n\n**Answer to the user.** ${text(change.reply)}` : ''}\n${links('Rules adopted', change.rules)}${links('Alternatives discarded', change.discarded)}\n- Sources added: ${change.references.length}\n- Compliance validation: ${change.problems.length ? `${change.problems.length} open` : 'PASS'}`;
  }).join('\n\n'), '### v1.0: Project initialized');
  return research.synthesis ? fill(source, 'synthesis', text(research.synthesis), '<!--\nAGENT:') : source;
}

/** Without the framework: everything about this research, for the lead and for the reader. */
export function withoutFramework(source: string): string {
  const end = '<!-- @end: framework.reference -->';
  return source.slice(source.indexOf(end) + end.length).replace(/^\s*---\s*/, '').trim();
}

/** What the lead reads: all of it. Only the notes about how to edit the file are left out. */
export const documentOf = (source: string): string => {
  const front = source.slice(0, source.indexOf('\nui_strings:'));
  const body = withoutFramework(source)
    .split('\n').filter((line) => !/^<!-- (@|Filled).*-->$/.test(line) && !/^<a id="[^"]+"><\/a>$/.test(line)).join('\n')
    .replace(/^\*\*(?:Block format|Supersession mechanics|Force keywords|Status lifecycle)[\s\S]*?\n\n/gm, '')
    .replace(/<!--\nAGENT:[\s\S]*?-->/, 'Not written yet.')
    .replace(/\[([^\]]+)\]\(#[^)]+\)/g, '$1').replace(/\n{3,}/g, '\n\n');
  return `${front}\n---\n\n${body}`;
};
