import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { git } from '../git.fixture';
import { put } from '../module-files.fixture';
import { commitsSince } from './commits';

let repo: string;

async function commit(file: string, subject: string, body = ''): Promise<void> {
  put(join(repo, file), subject);
  await git(repo, 'add', '.');
  await git(repo, 'commit', '-q', '-m', subject, ...(body ? ['-m', body] : []));
}

beforeEach(async () => {
  repo = mkdtempSync(join(tmpdir(), 'kroma-commits-'));
  await git(repo, 'init', '-q');
  await commit('modules/tv.acme.notes/module.json', 'feat(notes): first release');
  await git(repo, 'tag', 'tv.acme.notes@0.1.0');
});

describe('commitsSince', () => {
  it('lists the commits since the tag that touched the module, newest first, with their bodies', async () => {
    await commit('modules/tv.acme.notes/a.rs', 'fix(notes): keep the order');
    await commit('modules/tv.acme.other/a.rs', 'feat(other): unrelated');
    await commit(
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
