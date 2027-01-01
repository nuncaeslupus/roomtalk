/** Markdown of the chatbots as HTML for a file: nothing in it is active, and nothing is asked from the network. */
import MarkdownIt from 'markdown-it';
import { drawFormulas } from './formulas.ts';

export function safeMarkdown(formulas?: 'math' | 'letters'): MarkdownIt {
  const markdown = new MarkdownIt({ html: false, breaks: true, linkify: true });
  // Only whole addresses: "room.md" is not one.
  markdown.linkify.set({ fuzzyLink: false, fuzzyEmail: false });
  const { escapeHtml } = markdown.utils;
  const { rules } = markdown.renderer;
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
  return drawFormulas(markdown, formulas);
}
