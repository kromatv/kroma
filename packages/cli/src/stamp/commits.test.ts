import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commitsSince } from './commits';

let repo: string;

function git(...args: string[]): void {
  execFileSync(
    'git',
    ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args],
    { cwd: repo, stdio: 'ignore' },
  );
}

function commit(file: string, subject: string, body = ''): void {
  mkdirSync(join(repo, file, '..'), { recursive: true });
  writeFileSync(join(repo, file), subject);
  git('add', '.');
  git('commit', '-q', '-m', subject, ...(body ? ['-m', body] : []));
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'kroma-commits-'));
  git('init', '-q');
  commit('modules/tv.acme.notes/module.json', 'feat(notes): first release');
  git('tag', 'tv.acme.notes@0.1.0');
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe('commitsSince', () => {
  it('lists the commits since the tag that touched the module, newest first, with their bodies', async () => {
    commit('modules/tv.acme.notes/a.rs', 'fix(notes): keep the order');
    commit('modules/tv.acme.other/a.rs', 'feat(other): unrelated');
    commit(
      'modules/tv.acme.notes/b.rs',
      'refactor(notes): one store',
      'BREAKING CHANGE: new table',
    );

    const commits = await commitsSince(
      'tv.acme.notes@0.1.0',
      join(repo, 'modules/tv.acme.notes'),
      repo,
    );

    expect(commits).toEqual([
      { subject: 'refactor(notes): one store', body: 'BREAKING CHANGE: new table' },
      { subject: 'fix(notes): keep the order', body: '' },
    ]);
  });

  it('answers null when the checkout has no such tag', async () => {
    const commits = await commitsSince(
      'tv.acme.notes@9.9.9',
      join(repo, 'modules/tv.acme.notes'),
      repo,
    );

    expect(commits).toBeNull();
  });
});
