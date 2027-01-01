/** The formulas of the chatbots: where they are in a text, and how to draw them. */
import type MarkdownIt from 'markdown-it';
import temml from 'temml';

const LETTERS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', eta: 'η', theta: 'θ', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
  phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', approx: '≈', sim: '~', simeq: '≃', neq: '≠', ne: '≠', leq: '≤', le: '≤', geq: '≥', ge: '≥', ll: '≪', gg: '≫', propto: '∝', equiv: '≡',
  to: '→', rightarrow: '→', Rightarrow: '⇒', leftarrow: '←', leftrightarrow: '↔', infty: '∞', partial: '∂', nabla: '∇', sum: '∑', prod: '∏', int: '∫', in: '∈', notin: '∉', cup: '∪', cap: '∩', subset: '⊂',
  forall: '∀', exists: '∃', degree: '°', circ: '°', ldots: '…', dots: '…', cdots: '…', quad: ' ', qquad: ' ', left: '', right: '',
  ln: 'ln', log: 'log', exp: 'exp', sin: 'sin', cos: 'cos', tan: 'tan', min: 'min', max: 'max',
};
const FROM = '0123456789+-=()n', RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ';
const FROM_LOW = '0123456789+-=()aehijklmnoprstuvx', LOWERED = '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ';

function small(text: string, mark: '^' | '_'): string {
  const [from, to] = mark === '^' ? [FROM, RAISED] : [FROM_LOW, LOWERED];
  const all = [...text].map((letter) => [...to][from.indexOf(letter)]);
  if (text === '°') return text;
  return all.every(Boolean) ? all.join('') : `${mark}${text.length > 1 ? `(${text})` : text}`;
}

/** The formula in plain letters, or null when it has something that we do not know. */
function inLetters(tex: string): string | null {
  let text = tex.replace(/\{([,.])\}/g, '$1').replace(/\\[,;:! ]|~/g, ' ').replace(/\\([%$&#])/g, '$1');
  const group = (inside: string): string => (/[\s+\-·×/]/.test(inside.trim()) ? `(${inside.trim()})` : inside.trim());
  for (let before = ''; before !== text; ) {
    before = text;
    text = text
      .replace(/\\(?:text|textrm|mathrm|mathbf|mathit|textbf|operatorname|mathsf)\s*\{([^{}]*)\}/g, '$1')
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, over: string, under: string) => `${group(over)}/${group(under)}`)
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
      .replace(/\\([A-Za-z]+)/g, (all, name: string) => LETTERS[name] ?? all)
      .replace(/([_^])\s*(?:\{([^{}\\]*)\}|([^\s{}\\]))/g, (_, mark: '^' | '_', long?: string, one?: string) => small(long ?? one!, mark));
  }
  return /[\\{}]/.test(text) ? null : text.replace(/\s+/g, ' ').trim();
}

/** Rooms saved before 0.0.2 have formulas with the marks that Markdown puts before a sign: "\\beta\_1". */
function unmarked(tex: string): string {
  const hasCommand = /(?<!\\)(?:\\\\)*\\[A-Za-z]/.test(tex);
  return !hasCommand && /\\\\[A-Za-z,;:!%{}|]|\\[_*[\]]/.test(tex) ? tex.replace(/\\([\\*_[\]`>#+=~-])/g, '$1') : tex;
}

/** Two words in a row are a text, such as "$5 for one_thing and 6$". */
const isText = (tex: string): boolean => !tex.includes('\\') && /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(tex);

/** Prices such as "$5 and $10" are not formulas. */
function isFormula(tex: string, after: string): boolean {
  if (isText(tex)) return false;
  if (/^[A-Za-z]$/.test(tex) || /[\\^]/.test(tex)) return true;
  if (/[A-Za-z]/.test(after)) return false;
  return /[_={}]/.test(tex) || !/\s/.test(tex) || (/[<>+*/|-]/.test(tex) && !/[A-Za-z]{2}/.test(tex));
}

// The marks of a formula can have one more "\" in front, which Markdown put there.
const FORMULA = /\$\$([^$]+)\$\$|\\{1,2}\(((?:(?!\\\().)+?)\\{1,2}\)|(\\{1,3})\[([^$\n]+?)\\{1,3}\]|(?<![\\$\w])\$(?=\S)([^$\n]*?[^\s$\\])\$(?!\d)/y;

interface Found {
  tex: string;
  end: number;
  isDisplay: boolean;
}

function formulaAt(text: string, at: number): Found | null {
  FORMULA.lastIndex = at;
  const found = FORMULA.exec(text);
  if (!found) return null;
  const [all, double, round, marks, square, single] = found;
  const end = at + all.length;
  // "\[" is also how Markdown writes a plain "[".
  if (square !== undefined && !(marks === '\\' ? /(?<!\\)\\[A-Za-z]/ : /\S/).test(square)) return null;
  if (single !== undefined && !isFormula(single, text[end] ?? '')) return null;
  const tex = (double ?? round ?? square ?? single)!;
  return tex.trim() ? { tex, end, isDisplay: double !== undefined || square !== undefined } : null;
}

/** Changes the formulas of a line, and not its code. */
export const eachFormula = (line: string, change: (tex: string, all: string) => string): string =>
  line.split(/(`+[^`]*`+)/).map((part, index) => {
    if (index % 2) return part;
    let text = '';
    for (let at = 0; at < part.length; ) {
      const found = /[$\\]/.test(part[at]!) ? formulaAt(part, at) : null;
      // A "\" and its sign go together.
      const end = found?.end ?? at + (part[at] === '\\' ? 2 : 1);
      const all = part.slice(at, end);
      text += found ? change(found.tex, all) : all;
      at = end;
    }
    return text;
  }).join('');

/** For the places that only show letters. */
export const lettersOf = (line: string): string => eachFormula(line, (tex, all) => inLetters(unmarked(tex)) ?? all);

/** As MathML, which browsers draw by themselves, or null when the formula has a mistake. Nothing in it is active: links and pictures are not trusted. */
function mathOf(tex: string, displayMode: boolean): string | null {
  try {
    return temml.renderToString(tex, { displayMode, throwOnError: true, trust: false, maxExpand: 500, maxSize: [20, 100] });
  } catch {
    return null;
  }
}

const OPENS = /^(?:\$\$|\\{1,3}\[)/;

/** A formula with lines of its own. */
function blockAt(text: string): string | null {
  const open = OPENS.exec(text)?.[0];
  if (!open) return null;
  const close = open === '$$' ? /\$\$$/ : /\\{1,3}\]$/;
  const inside = text.slice(open.length);
  if (!close.test(inside)) return null;
  const tex = inside.replace(close, '').trim();
  if (!tex || tex.includes('$') || /\\{1,3}\]/.test(tex) && open !== '$$') return null;
  return open === '\\[' && (!/[\\^_=]/.test(tex) || isText(tex)) ? null : tex;
}

/** `letters` is for a page that will become a document, where MathML is lost. */
export function drawFormulas(markdown: MarkdownIt, as: 'math' | 'letters' = 'math'): MarkdownIt {
  const { escapeHtml } = markdown.utils;
  const draw = (written: string, all: string, isDisplay: boolean): string => {
    const tex = unmarked(written);
    const math = as === 'math' ? mathOf(tex, isDisplay) : null;
    return math ?? escapeHtml(inLetters(tex) ?? all);
  };
  markdown.inline.ruler.before('escape', 'formula', (state, silent) => {
    const found = formulaAt(state.src, state.pos);
    if (!found || found.end > state.posMax) return false;
    if (!silent) Object.assign(state.push('formula', 'math', 0), { content: found.tex, markup: state.src.slice(state.pos, found.end), block: found.isDisplay });
    state.pos = found.end;
    return true;
  });
  markdown.block.ruler.before('fence', 'formula_block', (state, start, end, silent) => {
    if (state.sCount[start]! - state.blkIndent >= 4) return false;
    const from = state.bMarks[start]! + state.tShift[start]!;
    if (!OPENS.test(state.src.slice(from, from + 4))) return false;
    for (let line = start; line < end && !state.isEmpty(line) && (line === start || state.sCount[line]! >= state.blkIndent); line++) {
      const all = state.getLines(start, line + 1, state.blkIndent, false).trim();
      const tex = blockAt(all);
      if (tex === null) continue;
      if (silent) return true;
      Object.assign(state.push('formula_block', 'math', 0), { content: tex, markup: all, block: true, map: [start, line + 1] });
      state.line = line + 1;
      return true;
    }
    return false;
  }, { alt: ['paragraph', 'blockquote', 'list'] });
  const { rules } = markdown.renderer;
  rules.formula = (all, index) => draw(all[index]!.content, all[index]!.markup, all[index]!.block);
  rules.formula_block = (all, index) => `<p class="formula">${draw(all[index]!.content, all[index]!.markup, true)}</p>\n`;
  return markdown;
}
