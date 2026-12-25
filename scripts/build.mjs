import { cpSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

rmSync('dist', { recursive: true, force: true });
await build({
  entryPoints: { background: 'src/background.ts', content: 'src/content.ts', page: 'src/page/page.ts' },
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  logLevel: 'warning',
});
for (const file of ['manifest.json', '_locales']) cpSync(`src/${file}`, `dist/${file}`, { recursive: true });
for (const file of ['page.html', 'page.css']) cpSync(`src/page/${file}`, `dist/${file}`);
