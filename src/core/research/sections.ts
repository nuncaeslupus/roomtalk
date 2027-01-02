/** Reads the parts of an answer. Each one starts with a heading such as "## RT-BRIEF", which survives any chatbot's formatting. */

const MARK = /^\s*(?:#{1,6}\s+)?[*_`]*RT-([A-Z]+)[*_`:]*\s*$/;

/** A heading of a part, as chatbots write it: Markdown may escape its hyphen. */
export const partOf = (line: string): string | null => MARK.exec(line.replaceAll('\\', ''))?.[1] ?? null;

export function readSections(answer: string): Map<string, string> {
  const parts = new Map<string, string[]>();
  let current: string[] | null = null;
  let inCode = false;
  for (const line of answer.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) inCode = !inCode;
    const name = inCode ? null : partOf(line);
    if (name) {
      current = parts.get(name) ?? [];
      parts.set(name, current);
    } else current?.push(line);
  }
  return new Map([...parts].map(([name, lines]) => [name, lines.join('\n').trim()]));
}

const isNone = (text: string): boolean => /^[\s\-*_]*(none|ningun[oa]?|n\/a)?[\s.*_]*$/i.test(text);

/** The items of a list, with what hangs from each one. A text without a list is a single item. */
export function readItems(text = ''): string[] {
  const items: string[] = [];
  for (const line of text.split('\n')) {
    const start = /^(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (start) items.push(start[1]!);
    else if (items.length) items[items.length - 1] += `\n${line}`;
    else if (line.trim()) items.push(line);
  }
  return items.map((item) => item.trim()).filter((item) => !isNone(item));
}

const plain = (cell: string): string => cell.replace(/\*\*|__|`/g, '').replaceAll('\\|', '|').replace(/\\([-_[\]*.#])/g, '$1').trim();

export interface Row {
  id: string | null;
  topic: string;
  question: string;
}

/** The queue is asked for as a table of ID, topic and question. A list with "topic: question" also works. */
export function readQueue(text = ''): Row[] {
  const isTable = /^\s*\|/m.test(text);
  const cells = isTable
    ? text.split('\n').filter((line) => line.trim().startsWith('|')).map((line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(plain))
        // Without its heading and the line below it.
        .filter((row, index) => index > 0 && !row.every((cell) => /^[\s:-]*$/.test(cell)))
    : readItems(text).map((item) => {
        const [, id = '', rest = ''] = /^(Q-\d+|new)?[\s:.,|–—-]*([\s\S]*)$/i.exec(plain(item))!;
        const [, topic = rest, question = ''] = /^(.{3,120}?)(?::|\s[–—-])\s+([\s\S]+)$/.exec(rest) ?? [];
        return [id, topic, question];
      });
  return cells
    .map((row) => (row.length > 2 ? row : ['', ...row]))
    .map(([id = '', topic = '', question = '']) => ({ id: /^Q-\d+$/i.test(id) ? id.toUpperCase() : null, topic, question: question || topic }))
    // A row of dashes says that nothing is left.
    .filter((row) => /[\p{L}\p{N}]/u.test(row.topic) && !isNone(row.topic));
}

/** A table without any topic: the lead says that nothing is left. */
export const isEmptyQueue = (text = ''): boolean => /^\s*\|/m.test(text) && readQueue(text).length === 0;

/** For people: "RT-BRIEF" is only "Brief". */
export const readable = (answer: string): string =>
  answer.split('\n').map((line) => {
    const name = partOf(line);
    return name ? `### ${name[0]}${name.slice(1).toLowerCase()}` : line;
  }).join('\n');
