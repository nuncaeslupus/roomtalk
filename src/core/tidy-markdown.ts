/** Chatbots write tables and formulas that Markdown does not understand: here they become what the reader expects. */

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
function formula(tex: string): string | null {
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

const plain = (all: string, tex: string): string => {
  const text = formula(tex);
  return text === null ? all : text.replace(/[_*|<`[\]]/g, '\\$&');
};

/** Prices such as "$5 and $10" are not formulas. */
const drawFormulas = (line: string): string =>
  line.split(/(`+[^`]*`+)/).map((part, index) => (index % 2 ? part : part
    .replace(/\$\$([^$]+)\$\$/g, plain)
    .replace(/\\\((.+?)\\\)/g, plain)
    .replace(/\\\[(.+?)\\\]/g, (all, tex: string) => (/[\\^_=]/.test(tex) ? plain(all, tex) : all))
    .replace(/(?<![\\$\w])\$(?=\S)([^$]*?[^\s$\\])\$(?!\d)/g, (all, tex: string) => (/[\\^_={}]/.test(tex) || /^[A-Za-z]$/.test(tex) ? plain(all, tex) : all)))).join('');

const RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const cells = (line: string): number => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).length;
/** "(g/kg | g/m³)" is one cell. */
const joinInside = (line: string): string => line.replace(/\([^()]*\)/g, (inside) => inside.replace(/(?<!\\)\|/g, '\\|'));

/** Without as many columns in its rule as in its title, a table is not drawn at all. */
function mendTable(lines: string[], at: number): void {
  const wanted = cells(lines[at]!);
  const ruled = cells(lines[at + 1]!);
  const fits = (line: string): string => (cells(line) > ruled && cells(joinInside(line)) === ruled ? joinInside(line) : line);
  const rows: number[] = [];
  for (let row = at + 2; lines[row]?.includes('|'); row++) rows.push(row);
  const columns = Math.max(wanted, ...rows.map((row) => cells(lines[row]!)));
  const isJoined = [at, ...rows].every((row) => cells(fits(lines[row]!)) <= ruled);
  if (isJoined) for (const row of [at, ...rows]) lines[row] = fits(lines[row]!);
  if (cells(lines[at]!) === ruled && isJoined) return;
  lines[at] = `${lines[at]!.trim().replace(/^\|?/, '|').replace(/(?<!\\)\|?$/, '|')}${' |'.repeat(columns - wanted)}`;
  lines[at + 1] = `|${' --- |'.repeat(columns)}`;
}

export function tidyMarkdown(text: string): string {
  const lines = text.split('\n');
  let fence = '';
  for (let at = 0; at < lines.length; at++) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(lines[at]!)?.[1];
    if (mark && (!fence || mark.startsWith(fence))) fence = fence ? '' : mark;
    if (mark || fence) continue;
    if (lines[at]!.includes('$') || /\\[([]/.test(lines[at]!)) lines[at] = drawFormulas(lines[at]!);
    if (at && lines[at]!.includes('|') && RULE.test(lines[at]!) && lines[at - 1]!.includes('|')) mendTable(lines, at - 1);
  }
  return lines.join('\n');
}
