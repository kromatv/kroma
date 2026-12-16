import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { LIST, compareTwins, report, twinsOf } from './shell-twins.mjs';

const script = fileURLToPath(new URL('../scripts/shell-twins.mjs', import.meta.url));

it('finds a component name both shells hold, with every path that holds it', () => {
  const twins = twinsOf([
    'clients/web/src/features/catalog/detail/detail.component.tsx',
    'clients/mobile/src/components/detail.component.tsx',
    'clients/web/src/shared/ui/row.component.tsx',
    'clients/web/src/shared/session.hook.ts',
    'clients/mobile/src/shared/session.hook.ts',
    'clients/web/src/player.tsx',
    'clients/mobile/src/player.tsx',
    'clients/tizen/src/row.component.tsx',
    'packages/app/src/detail/detail.component.tsx',
  ]);

  assert.deepEqual(twins, {
    'detail.component.tsx': [
      'clients/mobile/src/components/detail.component.tsx',
      'clients/web/src/features/catalog/detail/detail.component.tsx',
    ],
  });
});

it('separates a twin the list does not name from a listed name no longer in both shells', () => {
  const twins = { 'detail.component.tsx': ['a', 'b'], 'row.component.tsx': ['c', 'd'] };
  const known = { 'detail.component.tsx': 'different things', 'gate.component.tsx': 'kept apart' };

  const gaps = compareTwins(known, twins);

  assert.deepEqual(gaps.fresh, [{ name: 'row.component.tsx', paths: ['c', 'd'] }]);
  assert.deepEqual(gaps.stale, ['gate.component.tsx']);
});

it('says nothing when the shells and the list agree', () => {
  assert.equal(report({ fresh: [], stale: [] }), '');
});

function project(known) {
  const root = mkdtempSync(join(tmpdir(), 'kroma-shell-twins-'));
  mkdirSync(join(root, dirname(LIST)), { recursive: true });
  writeFileSync(join(root, LIST), JSON.stringify(known));
  return root;
}

function write(root, path) {
  mkdirSync(join(root, dirname(path)), { recursive: true });
  writeFileSync(join(root, path), 'export function Row() {}\n');
}

function check(root) {
  return spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: { ...process.env, KROMA_LINT_ROOT: root },
  });
}

it('passes on listed twins, then fails on a new twin and on a stale entry', () => {
  const root = project({ 'gate.component.tsx': 'each shell asks its own server' });
  try {
    write(root, 'clients/web/src/shared/gate.component.tsx');
    write(root, 'clients/mobile/src/components/gate.component.tsx');
    write(root, 'clients/tizen/src/row.component.tsx');
    write(root, 'clients/mobile/src/row.hook.ts');
    write(root, 'clients/web/src/row.hook.ts');
    const listed = check(root);
    assert.equal(listed.status, 0, listed.stderr);
    assert.equal(listed.stderr, '');

    write(root, 'clients/web/src/features/row.component.tsx');
    write(root, 'clients/mobile/src/row.component.tsx');
    const fresh = check(root);
    assert.equal(fresh.status, 1);
    assert.match(fresh.stderr, /clients\/web\/src\/features\/row\.component\.tsx/);
    assert.match(fresh.stderr, /clients\/mobile\/src\/row\.component\.tsx/);
    assert.match(fresh.stderr, /@kromatv\/app/);

    rmSync(join(root, 'clients/mobile/src/components/gate.component.tsx'));
    rmSync(join(root, 'clients/mobile/src/row.component.tsx'));
    const stale = check(root);
    assert.equal(stale.status, 1);
    assert.match(stale.stderr, /Remove[^\n]*\n {2}gate\.component\.tsx/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
