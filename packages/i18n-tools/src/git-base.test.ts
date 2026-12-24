import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { baseReader, type Git, gitBase } from './git-base.ts';

const MANIFEST = '{ "version": "0.3.4" }\n';

function gitAnswering(answers: Record<string, string>): Git {
  return (dir, args) => answers[`${dir}: ${args.join(' ')}`] ?? null;
}

describe('a file as the base branch has it', () => {
  it('is read where the branch left origin/main, from the folder the file is in', () => {
    const git = gitAnswering({
      '/work/notes: merge-base HEAD origin/main': 'a1b2c3\n',
      '/work/notes: show a1b2c3:./module.json': MANIFEST,
    });

    expect(baseReader(git)('/work/notes/module.json')).toBe(MANIFEST);
  });

  it('is read where the branch left main when there is no origin', () => {
    const git = gitAnswering({
      '/work/notes: merge-base HEAD main': 'd4e5f6\n',
      '/work/notes: show d4e5f6:./module.json': MANIFEST,
    });

    expect(baseReader(git)('/work/notes/module.json')).toBe(MANIFEST);
  });

  it('is nothing outside git, or with no main line to start from', () => {
    expect(baseReader(gitAnswering({}))('/work/notes/module.json')).toBeNull();
  });
});

describe('the git command', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kroma-i18n-git-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('gives nothing for a file that is in no repository', () => {
    writeFileSync(join(dir, 'module.json'), MANIFEST);

    expect(gitBase(join(dir, 'module.json'))).toBeNull();
  });

  it('gives a file as the main branch has it', () => {
    const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args]);
    const author = ['-c', 'user.name=Kroma', '-c', 'user.email=dev@kroma.test'];
    writeFileSync(join(dir, 'module.json'), MANIFEST);
    git('init', '-q', '-b', 'main');
    git('add', 'module.json');
    git(...author, 'commit', '-q', '--no-gpg-sign', '-m', 'first');
    writeFileSync(join(dir, 'module.json'), '{}');

    expect(gitBase(join(dir, 'module.json'))).toBe(MANIFEST);
  });
});
