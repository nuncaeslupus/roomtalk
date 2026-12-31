import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// The one of Roomtalk is its name in Firefox, not an address.
const ALLOWED = /^roomtalk@nuncaeslupus\.github\.io$|@(example\.(com|org)|users\.noreply\.github\.com)$|^(noreply@anthropic\.com|git@github\.com)$/;

test('test_repository_files_have_no_email_addresses', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
    .split('\n')
    .filter((name) => name && !/^(claude-arsenal|\.claude)\/|pnpm-lock/.test(name));
  const found = files.flatMap((name) =>
    (readFileSync(name, 'utf8').match(/[\w.+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}\b/gi) ?? [])
      .filter((address) => !ALLOWED.test(address))
      .map((address) => `${name}: ${address}`),
  );
  expect(found).toEqual([]);
});
