// Fails when the extension could reach more than the owner approved.
// Usage: node scripts/permission-guard.mjs [approved-list.json]
// On a pull request, pass the list of the base branch: a change cannot approve itself.
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { manifestFor } from './manifest.mjs';

const KNOWN_KEYS = new Set([
  'manifest_version', 'key', 'name', 'description', 'version', 'default_locale', 'minimum_chrome_version',
  'action', 'icons', 'background', 'permissions', 'optional_permissions', 'host_permissions',
  'optional_host_permissions', 'content_scripts', 'browser_specific_settings',
]);

const OUTSIDE_CODE = [
  [/\beval\s*\(/, 'eval'],
  [/\bnew\s+Function\b/, 'new Function'],
  [/\bimportScripts\s*\(/, 'importScripts'],
  [/\bimport\s*\(\s*(?!['"]\.)/, 'import() of something that is not a local file'],
  [/<script[^>]+src\s*=\s*["']?(https?:)?\/\//i, 'script from another site'],
  [/createElement\(\s*['"]script['"]/, 'script element'],
];

/** @returns {string[]} what the manifest asks for beyond the approved list */
export function manifestProblems(manifest, approved) {
  const permissions = [...(manifest.permissions ?? []), ...(manifest.optional_permissions ?? [])];
  const sites = [
    ...(manifest.host_permissions ?? []),
    ...(manifest.optional_host_permissions ?? []),
    ...(manifest.content_scripts ?? []).flatMap((script) => script.matches ?? []),
  ];
  return [
    ...Object.keys(manifest).filter((key) => !KNOWN_KEYS.has(key)).map((key) => `manifest key: ${key}`),
    ...permissions.filter((item) => !approved.permissions.includes(item)).map((item) => `permission: ${item}`),
    ...[...new Set(sites)].filter((item) => !approved.sites.includes(item)).map((item) => `site: ${item}`),
  ];
}

/** @returns {string[]} ways in which the source loads code from outside */
export function outsideCodeProblems(files) {
  return Object.entries(files).flatMap(([name, text]) =>
    OUTSIDE_CODE.filter(([pattern]) => pattern.test(text)).map(([, what]) => `${name}: ${what}`),
  );
}

export function sourceFiles(root = 'src') {
  const names = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((name) => /\.(ts|js|html)$/.test(name));
  return Object.fromEntries(names.map((name) => [name, readFileSync(`${root}/${name}`, 'utf8')]));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const approved = read(process.argv[2] ?? 'approved-permissions.json');
  const problems = [
    ...new Set(['chrome', 'store', 'firefox'].flatMap((target) => manifestProblems(manifestFor(read('src/manifest.json'), target), approved))),
    ...outsideCodeProblems(sourceFiles()),
  ];
  for (const problem of problems) console.error(`Not approved by the owner: ${problem}`);
  process.exit(problems.length ? 1 : 0);
}
