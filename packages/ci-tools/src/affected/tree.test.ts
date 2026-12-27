import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { afterAll, expect, it } from 'vitest';
import { TempRoot } from '../temp-root.fixture';
import { trackedTree } from './tree';

const repo = new TempRoot();

afterAll(() => rmSync(repo.path, { recursive: true, force: true }));

it('lists what git holds and what is new, without what is ignored or deleted', () => {
  repo.write({ '.gitignore': 'dist\n', 'kept.ts': 'kept', 'gone.ts': '', 'dist/out.js': '' });
  execFileSync('git', ['init', '--quiet'], { cwd: repo.path });
  execFileSync('git', ['add', '.'], { cwd: repo.path });
  repo.write({ 'new.ts': '' });
  rmSync(repo.at('gone.ts'));

  const tree = trackedTree(repo.path);

  expect([...tree.files].sort()).toEqual(['.gitignore', 'kept.ts', 'new.ts']);
  expect(tree.read('kept.ts')).toBe('kept');
});
