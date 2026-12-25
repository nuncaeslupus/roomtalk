export const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** Points a link to a file made here. A plain link needs no permission to download. */
export function offerFile(id: string, name: string, text: string): void {
  const link = byId<HTMLAnchorElement>(id);
  if (link.href) URL.revokeObjectURL(link.href);
  link.href = URL.createObjectURL(new Blob([text], { type: name.endsWith('.md') ? 'text/markdown' : 'application/json' }));
  link.download = name;
}
