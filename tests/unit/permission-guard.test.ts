import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { manifestProblems, outsideCodeProblems } from '../../scripts/permission-guard.mjs';

const manifest = JSON.parse(readFileSync('src/manifest.json', 'utf8'));
const approved = JSON.parse(readFileSync('approved-permissions.json', 'utf8'));

describe('permission guard', () => {
  test('test_permission_guard_current_extension_passes', () => {
    expect(() => execFileSync('node', ['scripts/permission-guard.mjs'], { stdio: 'pipe' })).not.toThrow();
  });

  test('test_permission_guard_new_site_fails', () => {
    const site = 'https://example.com/*';
    expect(manifestProblems({ ...manifest, host_permissions: [...manifest.host_permissions, site] }, approved)).toEqual([`site: ${site}`]);
    expect(manifestProblems({ ...manifest, optional_host_permissions: [site] }, approved)).toEqual([`site: ${site}`]);
    expect(manifestProblems({ ...manifest, content_scripts: [{ matches: [site] }] }, approved)).toEqual([`site: ${site}`]);
  });

  test('test_permission_guard_new_permission_or_key_fails', () => {
    expect(manifestProblems({ ...manifest, permissions: ['cookies'] }, approved)).toEqual(['permission: cookies']);
    expect(manifestProblems({ ...manifest, externally_connectable: {} }, approved)).toEqual(['manifest key: externally_connectable']);
  });

  test.each([
    'eval(text)',
    'new Function(text)',
    'await import("https://example.com/a.js")',
    'await import(address)',
    '<script src="https://example.com/a.js"></script>',
    'document.createElement("script")',
  ])('test_permission_guard_outside_code_fails: %s', (text) => {
    expect(outsideCodeProblems({ file: text })).toHaveLength(1);
  });
});
