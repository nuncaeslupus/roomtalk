import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { manifestFor } from '../../scripts/manifest.mjs';

const manifest = JSON.parse(readFileSync('src/manifest.json', 'utf8')) as Record<string, unknown>;

test.each(['store', 'firefox'] as const)('test_manifest_for_%s_asks_for_the_same_access', (target) => {
  const other = manifestFor(manifest, target) as Record<string, unknown>;
  for (const key of ['permissions', 'host_permissions', 'content_scripts', 'version']) expect(other[key]).toEqual(manifest[key]);
  expect(other).not.toHaveProperty('key');
});

test('test_manifest_for_firefox_keeps_its_id', () => {
  // Another ID is another extension for Firefox's store, and closes Google's sign-in.
  expect(manifestFor(manifest, 'firefox')).toMatchObject({
    background: { scripts: ['background.js'] },
    browser_specific_settings: { gecko: { id: 'roomtalk@nuncaeslupus.github.io' } },
  });
});
