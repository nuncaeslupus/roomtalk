const MAX = 70;

/** A short name for a question that can be a page long: its first sentence, or as much of it as fits. It ends in "…" when there is more. */
export function titleOf(question: string): string {
  const line = question.split('\n').map((text) => text.replace(/^[\s#>*-]+|[\s*]+$/g, '')).find(Boolean) ?? '';
  const sentence = /^.*?[.?!…](?=\s|$)/u.exec(line)?.[0] ?? line;
  // A very short start, as in "Hi.", says nothing alone.
  const start = sentence.length < 15 ? line : sentence;
  if (start === question.trim() && start.length <= MAX) return start;
  if (start.length <= MAX) return `${start.replace(/[\s.,;:…]+$/, '')}…`;
  const cut = start.slice(0, MAX);
  const space = cut.lastIndexOf(' ');
  return `${(space > MAX / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`;
}

export const roomTitle = (room: { title?: string | null; question: string }): string => room.title || titleOf(room.question);

/** The title already says everything. */
export const isWhole = (question: string): boolean => titleOf(question) === question.trim();
