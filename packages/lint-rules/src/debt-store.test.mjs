import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { areaOf, extendsOf, readDebt, splitByArea, writeDebt } from './debt-store.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));

let root;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'kroma-debt-store-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const COUNTS = {
  'eslint/curly': { 'clients/web/src/a.ts': 2, 'packages/ui/src/b.ts': 1 },
  'eslint/no-var': { 'packages/ui/src/b.ts': 3, 'vite.config.ts': 1 },
};

const recorded = (path) =>
  JSON.parse(readFileSync(join(root, 'packages/lint-rules/debt', path), 'utf8'));

it('keeps a file with its package, and one of no package at the root', () => {
  assert.equal(areaOf('packages/ui/src/core/theme.ts'), 'packages/ui');
  assert.equal(areaOf('modules/tv.kroma.vpn/ui/src/page.tsx'), 'modules/tv.kroma.vpn');
  assert.equal(areaOf('packages/README.mjs'), 'root');
  assert.equal(areaOf('vite.config.ts'), 'root');
});

it('parts the counts by package', () => {
  assert.deepEqual(splitByArea(COUNTS), {
    'clients/web': { 'eslint/curly': { 'clients/web/src/a.ts': 2 } },
    'packages/ui': {
      'eslint/curly': { 'packages/ui/src/b.ts': 1 },
      'eslint/no-var': { 'packages/ui/src/b.ts': 3 },
    },
    root: { 'eslint/no-var': { 'vite.config.ts': 1 } },
  });
});

it('reads back what it wrote, and nothing from a repository that recorded nothing', () => {
  assert.deepEqual(readDebt(root), {});

  writeDebt(root, COUNTS);

  assert.deepEqual(readDebt(root), COUNTS);
});

it('switches each rule off beside the counts of its package', () => {
  writeDebt(root, COUNTS);

  assert.deepEqual(recorded('clients/web/oxlintrc.json'), {
    overrides: [{ files: ['clients/web/src/a.ts'], rules: { 'eslint/curly': 'off' } }],
  });
});

it('keeps the files of a package that owes nothing any more, empty', () => {
  writeDebt(root, COUNTS);

  writeDebt(root, { 'eslint/no-var': COUNTS['eslint/no-var'] });

  assert.deepEqual(recorded('clients/web/counts.json'), {});
  assert.deepEqual(recorded('clients/web/oxlintrc.json'), { overrides: [] });
  assert.deepEqual(extendsOf(root), [
    './packages/lint-rules/debt/clients/web/oxlintrc.json',
    './packages/lint-rules/debt/packages/ui/oxlintrc.json',
    './packages/lint-rules/debt/root/oxlintrc.json',
  ]);
});

it('is extended whole by the config of this repository', () => {
  const config = JSON.parse(readFileSync(join(repo, '.oxlintrc.json'), 'utf8'));

  assert.deepEqual(config.extends, extendsOf(repo));
});
