/** The research as one document: for the lead, for the reader and for the storage. */
import type { RoomLanguage } from '../code.ts';
import type { Entry, Research } from './research.ts';

const TITLES = {
  en: {
    project: 'Project', synthesis: 'Conclusions', findings: 'Findings', rules: 'Adopted rules', discarded: 'Discarded alternatives', notes: 'Notes of each topic',
    queue: 'Topics still to research', references: 'References', history: 'History', topic: 'Topic', finding: 'Finding', question: 'Question',
    superseded: 'superseded by', version: 'Version', started: 'Goal, sources and topics defined.',
  },
  es: {
    project: 'Proyecto', synthesis: 'Conclusiones', findings: 'Resultados', rules: 'Reglas adoptadas', discarded: 'Alternativas descartadas', notes: 'Notas de cada tema',
    queue: 'Temas pendientes', references: 'Referencias', history: 'Historia', topic: 'Tema', finding: 'Resultado', question: 'Pregunta',
    superseded: 'sustituida por', version: 'Versión', started: 'Objetivo, fuentes y temas definidos.',
  },
} satisfies Record<RoomLanguage, Record<string, string>>;

const cell = (text: string): string => text.replace(/\s*\n\s*/g, ' ').replace(/(?<!\\)\|/g, '\\|');
const table = (head: string[], rows: string[][]): string =>
  [head, head.map(() => '---'), ...rows].map((row) => `| ${row.map(cell).join(' | ')} |`).join('\n');

/** The headings that a chatbot wrote go below ours. */
const lower = (text: string): string => {
  let inCode = false;
  return text.split('\n').map((line) => {
    if (/^\s*(```|~~~)/.test(line)) inCode = !inCode;
    return inCode ? line : line.replace(/^#{1,4}(?=\s)/, '####');
  }).join('\n');
};

/** `most`: with a longer document, the notes of the oldest topics are left out. Their findings, rules and references stay. */
export function documentOf(research: Research, title: string, language: RoomLanguage, most = Infinity): string {
  const words = TITLES[language];
  const entries = (list: Entry[]): string =>
    list.map(({ id, text, from, supersededBy }) => `- **${id}** (${from}${supersededBy ? `, ${words.superseded} ${supersededBy}` : ''}) ${text.replace(/\n/g, '\n  ')}`).join('\n');
  const write = (skipped: number): string => {
    const { findings } = research;
    const parts: [string, string][] = [
      [words.synthesis, lower(research.synthesis ?? '')],
      [words.project, lower(research.project)],
      [words.findings, findings.length ? table(['ID', words.topic, words.finding], findings.map(({ id, topic, finding }) => [id, topic, finding])) : ''],
      [words.rules, entries(research.rules)],
      [words.discarded, entries(research.discarded)],
      [words.queue, research.queue.length ? table(['ID', words.topic, words.question], research.queue.map(({ id, topic, question }) => [id, topic, question])) : ''],
      [words.notes, findings.map(({ id, topic, notes }, index) => `### ${id}: ${topic}\n\n${index < skipped ? '(Left out here for length: see its finding.)' : lower(notes)}`).join('\n\n')],
      [words.references, [...new Set(findings.flatMap(({ references }) => references))].map((item) => `- ${item.replace(/\n/g, '\n  ')}`).join('\n')],
      [words.history, [
        ...findings.map(({ id, date, summary }, index) => `- **1.${index + 1}** (${date}, ${id}) ${summary.replace(/\n+/g, '\n  ')}`).reverse(),
        `- **1.0** ${words.started}`,
      ].join('\n')],
    ];
    return [`# ${title}`, `${words.version} ${research.version} · ${research.date}`, ...parts.filter(([, text]) => text).map(([name, text]) => `## ${name}\n\n${text}`)].join('\n\n') + '\n';
  };
  let text = write(0);
  for (let skipped = 1; text.length > most && skipped < research.findings.length; skipped++) text = write(skipped);
  return text;
}
