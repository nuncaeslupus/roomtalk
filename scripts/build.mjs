// `--pretend` builds a copy for the browser tests that talks to pretend chatbots.
import { cpSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

const pretend = process.argv.includes('--pretend');
const out = pretend ? 'dist-pretend' : 'dist';

rmSync(out, { recursive: true, force: true });
await build({
  entryPoints: { background: 'src/background.ts', content: 'src/content.ts', page: 'src/page/page.ts' },
  outdir: out,
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  conditions: pretend ? ['pretend'] : [],
  logLevel: 'warning',
});
for (const file of ['manifest.json', '_locales']) cpSync(`src/${file}`, `${out}/${file}`, { recursive: true });
for (const file of ['page.html', 'page.css']) cpSync(`src/page/${file}`, `${out}/${file}`);
