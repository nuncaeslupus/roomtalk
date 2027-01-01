// `--pretend` builds a copy for the browser tests that talks to pretend chatbots.
// `--firefox` builds for Firefox, and `--store` for the stores of Chrome and Edge.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { manifestFor } from './manifest.mjs';

const pretend = process.argv.includes('--pretend');
const target = ['firefox', 'store'].find((name) => process.argv.includes(`--${name}`)) ?? 'chrome';
const out = ['dist', ...(target === 'chrome' ? [] : [target]), ...(pretend ? ['pretend'] : [])].join('-');

rmSync(out, { recursive: true, force: true });
await build({
  entryPoints: { background: 'src/background.ts', content: 'src/content.ts', draw: 'src/draw.ts', page: 'src/page/page.ts' },
  outdir: out,
  bundle: true,
  format: 'iife',
  target: target === 'firefox' ? 'firefox140' : 'chrome120',
  conditions: pretend ? ['pretend'] : [],
  logLevel: 'warning',
});
writeFileSync(`${out}/manifest.json`, `${JSON.stringify(manifestFor(JSON.parse(readFileSync('src/manifest.json', 'utf8')), target), null, 2)}\n`);
for (const file of ['_locales', 'icons']) cpSync(`src/${file}`, `${out}/${file}`, { recursive: true });
for (const file of ['page.html', 'page.css']) cpSync(`src/page/${file}`, `${out}/${file}`);
// The licence of the fonts asks to go with them.
for (const [name, sets] of [['bricolage-grotesque', ['latin', 'latin-ext', 'vietnamese']], ['figtree', ['latin', 'latin-ext']]]) {
  const from = `node_modules/@fontsource-variable/${name}`;
  for (const set of sets) cpSync(`${from}/files/${name}-${set}-wght-normal.woff2`, `${out}/fonts/${name}-${set}.woff2`);
  cpSync(`${from}/LICENSE`, `${out}/fonts/${name}-LICENSE.txt`);
}
cpSync('node_modules/@fontsource/noto-sans-math/files/noto-sans-math-math-400-normal.woff2', `${out}/fonts/noto-sans-math.woff2`);
cpSync('node_modules/@fontsource/noto-sans-math/LICENSE', `${out}/fonts/noto-sans-math-LICENSE.txt`);
