import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { put } from '../module-files.fixture';
import { placeOf } from './place';

let root: string;

const SHARED = { workspaces: ['modules/*'], dependencies: { '@kromatv/sdk': '^1.2.3' } };

function checkout(): string {
  put(join(root, 'server', 'Cargo.toml'), '[package]\nversion = "1.2.3"\n');
  mkdirSync(join(root, 'modules'));
  return root;
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'kroma-place-'));
});

describe('placeOf', () => {
  it('joins the repository of modules a nested folder sits in', () => {
    const cwd = join(root, 'modules', 'tv.acme.notes');
    put(join(root, 'package.json'), SHARED);
    put(join(cwd, 'package.json'), { name: 'tv.acme.notes' });

    expect(placeOf(cwd)).toEqual({ cwd, home: 'shared', root });
  });

  it('joins the KROMA checkout before anything else', () => {
    put(join(checkout(), 'package.json'), SHARED);

    expect(placeOf(root)).toEqual({ cwd: root, home: 'kroma', root });
  });

  it.each([
    { what: 'one with no workspaces', manifest: { dependencies: SHARED.dependencies } },
    { what: 'one whose workspaces are elsewhere', manifest: { ...SHARED, workspaces: ['apps/*'] } },
    { what: 'one that is not on the SDK', manifest: { workspaces: SHARED.workspaces } },
  ])('leaves a module on its own in $what', ({ manifest }) => {
    put(join(root, 'package.json'), manifest);

    expect(placeOf(root)).toEqual({ cwd: root, home: 'own', root: null });
  });

  it('joins nothing when it was told not to', () => {
    put(join(root, 'package.json'), SHARED);

    expect(placeOf(root, { inRepo: false })).toEqual({ cwd: root, home: 'own', root: null });
  });
});
