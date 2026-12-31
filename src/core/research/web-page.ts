/** The document as one web page that opens anywhere, without scripts and without asking anything from the network. */
import MarkdownIt from 'markdown-it';
import type { RoomLanguage } from '../code.ts';

const STYLE = `
:root { color-scheme: light dark; --ground: #faf6e8; --ink: #16241f; --dim: #56625b; --line: #d8d0b8; --mint: #dcebe2; --link: #1f5f8a; }
@media (prefers-color-scheme: dark) { :root { --ground: #14261f; --ink: #f2efe2; --dim: #a9c0b4; --line: #35534695; --mint: #1d4438; --link: #9cc7ee; } }
body { margin: 0; background: var(--ground); color: var(--ink); font: 1.06rem/1.6 system-ui, sans-serif; overflow-wrap: anywhere; }
main { max-width: 50rem; margin: 0 auto; padding: 3rem 1.25rem 6rem; }
h1 { font-size: 2.2rem; line-height: 1.15; text-wrap: balance; }
h2 { margin: 3rem 0 0.75rem; padding-bottom: 0.3rem; border-bottom: 2px solid var(--line); font-size: 1.5rem; }
h3 { margin: 2rem 0 0.5rem; font-size: 1.2rem; }
h4 { margin: 1.4rem 0 0.4rem; font-size: 1.02rem; }
h1 + p { color: var(--dim); }
nav { margin: 2rem 0; padding: 1rem 1.25rem; border-radius: 1rem; background: var(--mint); }
nav ul { margin: 0; padding: 0; list-style: none; columns: 16rem; }
nav a { display: block; padding: 0.2rem 0; }
a { color: var(--link); }
table { display: block; overflow-x: auto; border-collapse: collapse; margin: 1rem 0; }
th, td { border: 1px solid var(--line); padding: 0.45rem 0.7rem; text-align: start; vertical-align: top; }
th { background: var(--mint); }
blockquote { margin: 1rem 0; padding-left: 1rem; border-left: 3px solid var(--line); }
pre { overflow-x: auto; padding: 0.9rem; border-radius: 0.6rem; background: var(--mint); }
code { font-size: 0.92em; }
a[href^="#"] { white-space: nowrap; }
:target { background: var(--mint); outline: 0.4rem solid var(--mint); }
@media print { nav { display: none; } body { background: #fff; color: #000; } }`;

const NAME = /\b(?:Q-\d{3,}|R-\d+|DA-\d+)\b/g;

export function toWebPage(text: string, title: string, language: RoomLanguage): string {
  const markdown = new MarkdownIt({ html: false, breaks: true, linkify: true });
  // Only whole addresses: "room.md" is not one.
  markdown.linkify.set({ fuzzyLink: false, fuzzyEmail: false });
  const { escapeHtml } = markdown.utils;
  const tokens = markdown.parse(text, {});
  const contents: string[] = [];
  const known = new Set<string>();
  tokens.forEach((token, index) => {
    const inline = tokens[index + 1];
    if (token.type !== 'heading_open' || !inline) return;
    if (token.tag === 'h2') {
      token.attrSet('id', `part-${contents.length + 1}`);
      contents.push(`<li><a href="#part-${contents.length + 1}">${escapeHtml(inline.content)}</a></li>`);
    }
    const name = token.tag === 'h3' ? /^Q-\d+/.exec(inline.content)?.[0] : undefined;
    if (name && !known.has(name)) {
      token.attrSet('id', name);
      known.add(name);
    }
  });
  // Rules and alternatives: the bold name that starts their item.
  for (const { type, children } of tokens) {
    const [, open, first] = type === 'inline' && children ? children : [];
    const name = open?.type === 'strong_open' ? /^(?:R|DA)-\d+$/.exec(first?.content ?? '')?.[0] : undefined;
    if (!name || known.has(name)) continue;
    open!.attrSet('id', name);
    known.add(name);
  }
  // Each name in the text goes to its place. A picture would call its site: it stays as a link.
  let inLink = 0;
  const { rules } = markdown.renderer;
  rules.link_open = (all, index, options, _, self) => (inLink++, self.renderToken(all, index, options));
  rules.link_close = (all, index, options, _, self) => (inLink--, self.renderToken(all, index, options));
  rules.heading_open = rules.link_open;
  rules.heading_close = rules.link_close;
  rules.text = (all, index) => {
    const plain = escapeHtml(all[index]!.content);
    const isName = all[index - 1]?.attrGet('id');
    return inLink || isName ? plain : plain.replace(NAME, (name) => (known.has(name) ? `<a href="#${name}">${name}</a>` : name));
  };
  rules.image = (all, index) => {
    const name = escapeHtml(all[index]!.content || String(all[index]!.attrGet('src')));
    return inLink ? name : `<a href="${escapeHtml(String(all[index]!.attrGet('src')))}">${name}</a>`;
  };
  const body = markdown.renderer.render(tokens, markdown.options, {});
  const nav = `<nav><ul>${contents.join('')}</ul></nav>`;
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width">
<title>${escapeHtml(title)}</title>
<style>${STYLE}
</style>
</head>
<body>
<main>
${body.replace('<h2', () => `${nav}\n<h2`)}</main>
</body>
</html>
`;
}
