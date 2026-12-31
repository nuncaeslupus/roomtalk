/** The complete report: every section of the document, with the look of research-buddy. It opens anywhere and asks nothing from the network. */
import MarkdownIt from 'markdown-it';
import { tidyMarkdown } from '../tidy-markdown.ts';
import type { RoomLanguage } from '../code.ts';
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

const SPANISH: Record<string, string> = {
  'Project Specification': 'Especificación del proyecto', 'Open Research Queue': 'Cola de investigación', 'Research Tracker': 'Seguimiento de la investigación',
  'Adopted Rules': 'Reglas adoptadas', 'Discarded Alternatives': 'Alternativas descartadas', 'Session Notes': 'Notas de sesión',
  'Reasoning Journey': 'Recorrido del razonamiento', References: 'Referencias', Changelog: 'Registro de cambios', 'Deliverable Synthesis': 'Síntesis',
  Domain: 'Dominio', 'Source tiers': 'Niveles de fuentes', 'Domain rules': 'Reglas del dominio',
  'Current State': 'Resumen', Goal: 'Objetivo', 'What was found': 'Qué se ha encontrado', 'What is left': 'Qué falta', 'Last change': 'Último cambio',
  'Nothing yet.': 'Nada todavía.', 'Nothing: every topic is researched.': 'Nada: todos los temas están investigados.', Topic: 'Tema', Finding: 'Resultado', Question: 'Pregunta',
  'Objective / key question.': 'Objetivo o pregunta clave.', 'Finding.': 'Resultado.', 'Prior context.': 'Contexto previo.', 'Pre-registration.': 'Registro previo de hipótesis.',
  'Hypothesis resolution.': 'Resolución de las hipótesis.', 'Results.': 'Resultados.', 'Sources consulted.': 'Fuentes consultadas.', 'Decisions adopted.': 'Decisiones adoptadas.',
  'Rejected claims.': 'Afirmaciones rechazadas.', 'Second-opinion evaluation.': 'Evaluación de las otras respuestas.', 'Cross-section impact.': 'Efecto en otras secciones.', 'Compliance validation.': 'Comprobaciones.',
  'Request of the user': 'Petición del usuario', Start: 'Inicio', 'Change that you asked for': 'Cambio que pediste', Conclusions: 'Conclusiones', 'Questions before the start': 'Preguntas antes de empezar', 'Answer of the user.': 'Respuesta del usuario.', 'Answer to the user.': 'Respuesta al usuario.',
  'Domain:': 'Dominio:', 'Deliverable type:': 'Tipo de entrega:', 'Final goal:': 'Objetivo final:', 'Timing:': 'Plazos:', 'Validation gate:': 'Criterio de validación:', 'Assumptions:': 'Supuestos:', 'Tier 1:': 'Nivel 1:', 'Tier 2:': 'Nivel 2:', 'Discovery:': 'Descubrimiento:', 'Never:': 'Nunca:',
};

/** The parts of the notes of a topic. Inside of them there can be headings of their own. */
const FIELDS = new Set(['Objective / key question.', 'Finding.', 'Prior context.', 'Pre-registration.', 'Hypothesis resolution.', 'Results.', 'Sources consulted.', 'Decisions adopted.', 'Rejected claims.', 'Second-opinion evaluation.', 'Cross-section impact.', 'Compliance validation.']);

/** What the source says to who edits it, and not to who reads it. */
const NOT_FOR_READERS = /^(\*\*(Block format|Supersession mechanics)|Specific venues per tier|Methodology rules specific|Pending topics in priority|Living status board|Each entry: |Newest first\. |Chronological narrative|One subsection per|All sources cited|Rules adopted during research|Permanent record of)/;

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

export function reportParts(research: Research, source: string, language: RoomLanguage): ReportPart[] {
  const say = (text: string): string => (language === 'es' ? SPANISH[text] ?? text : text);
  const markdown = new MarkdownIt({ html: false, breaks: true, linkify: true });
  // Only whole addresses: "room.md" is not one.
  markdown.linkify.set({ fuzzyLink: false, fuzzyEmail: false });
  const { escapeHtml } = markdown.utils;
  const { rules } = markdown.renderer;
  const sources = (rule: Rule): string => ([['Tier 1', rule.tier1], ['Tier 2', rule.tier2]] as const)
    .filter(([, items]) => items.length).map(([name, items]) => `<br>${name}: ${items.map((item) => markdown.renderInline(item)).join('; ')}`).join('');
  const fence = rules.fence!;
  rules.fence = (all, index, options, env, self) => {
    const rule = all[index]!.info.trim() === 'yaml rule' && research.rules.find((item) => item.id === /^id: (.+)$/m.exec(all[index]!.content)?.[1]);
    return rule ? `<p class="rt-rule">${rule.id} · ${rule.supersededBy ? 'SUPERSEDED' : rule.status} · ${rule.force} · v${rule.version}${sources(rule)}</p>\n` : fence(all, index, options, env, self);
  };
  // A picture would call its site: it stays as a link.
  rules.image = (all, index) => {
    const address = escapeHtml(String(all[index]!.attrGet('src')));
    return `<a href="${address}">${escapeHtml(all[index]!.content) || address}</a>`;
  };
  const open = rules.link_open ?? ((all, index, options, _, self) => self.renderToken(all, index, options));
  rules.link_open = (all, index, options, env, self) => {
    if (/^https?:/.test(String(all[index]!.attrGet('href')))) {
      all[index]!.attrSet('target', '_blank');
      all[index]!.attrSet('rel', 'noopener noreferrer');
    }
    return open(all, index, options, env, self);
  };

  let headings = 0;
  const draw = (id: string, name: string, text: string): ReportPart => {
    const tokens = markdown.parse(tidyMarkdown(text), {});
    const contents: ReportPart['contents'] = [];
    // The names of our own fields start their line, in bold.
    tokens.forEach(({ type, children }, index) => {
      if (type !== 'inline' || children?.[1]?.type !== 'strong_open' || !children[2]) return;
      if (FIELDS.has(children[2].content)) tokens[index - 1]!.attrJoin('class', 'rt-field');
      children[2].content = say(children[2].content);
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
      const title = say(inline.content);
      if (title !== inline.content) Object.assign(inline.children![0]!, { content: title });
      if (level === 3) contents.push({ id: `h-${headings}`, title: escapeHtml(title.replace(/[*_`]/g, '')), level });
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
