// Writes in `packages/` what each store takes. It stops if there are changes that are not in a commit.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const run = (command, args, cwd = '.') => execFileSync(command, args, { cwd, stdio: 'inherit' });
if (execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' })) {
  console.error('Commit your changes first: Firefox\'s store compares the package with the source.');
  process.exit(1);
}

const { version } = JSON.parse(readFileSync('src/manifest.json', 'utf8'));
const name = (what) => resolve(`packages/roomtalk-${version}-${what}.zip`);
rmSync('packages', { recursive: true, force: true });
mkdirSync('packages');
for (const [option, what] of [['--store', 'chrome'], ['--firefox', 'firefox']]) {
  run('node', ['scripts/build.mjs', option]);
  run('zip', ['-qrX', name(what), '.'], `dist${option.slice(1)}`);
}
// Edge takes the package of Chrome as it is.
copyFileSync(name('chrome'), name('edge'));
// Firefox's reviewers build it again from this. How to: "Build it" in README.md.
run('git', ['archive', '--format=zip', '-o', name('source'), 'HEAD', '--', 'README.md', 'LICENSE', 'package.json', 'pnpm-lock.yaml', 'tsconfig.json', 'scripts', 'src']);
