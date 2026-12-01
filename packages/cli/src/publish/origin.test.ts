import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { repoFromRemote, resolveRepo, resolveToken } from './origin';

const made: string[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function checkout(remote: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-origin-'));
  made.push(dir);
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['remote', 'add', 'origin', remote], { cwd: dir });
  return dir;
}

describe('repoFromRemote', () => {
  it('reads the repository out of every form of a GitHub remote', () => {
    const remotes = [
      'https://github.com/acme/kroma-notes.git',
      'https://github.com/acme/kroma-notes',
      'git@github.com:acme/kroma-notes.git',
      'ssh://git@github.com/acme/kroma-notes.git',
    ];

    expect(remotes.map(repoFromRemote)).toEqual(Array(4).fill('acme/kroma-notes'));
  });

  it('reads a remote on another host as no repository', () => {
    expect(repoFromRemote('https://gitlab.com/acme/kroma-notes.git')).toBeNull();
  });
});

describe('resolveRepo', () => {
  it('takes the repository it was given before the environment', async () => {
    vi.stubEnv('GITHUB_REPOSITORY', 'ci/repo');

    expect(await resolveRepo('acme/notes', '/nowhere')).toBe('acme/notes');
  });

  it('takes the repository a workflow runs in', async () => {
    vi.stubEnv('GITHUB_REPOSITORY', 'ci/repo');

    expect(await resolveRepo(undefined, '/nowhere')).toBe('ci/repo');
  });

  it('refuses a repository that is not owner/name', async () => {
    await expect(resolveRepo('notes', '/nowhere')).rejects.toThrow('is not owner/name');
  });

  it('reads the repository off the GitHub remote of the folder', async () => {
    const dir = checkout('git@github.com:acme/kroma-notes.git');

    vi.stubEnv('GITHUB_REPOSITORY', '');

    expect(await resolveRepo(undefined, dir)).toBe('acme/kroma-notes');
  });

  it('says how to name one when the folder has no GitHub remote', async () => {
    vi.stubEnv('GITHUB_REPOSITORY', '');

    await expect(resolveRepo(undefined, '/')).rejects.toThrow('pass --repo owner/name');
  });
});

describe('resolveToken', () => {
  it('falls back to GITHUB_TOKEN when GH_TOKEN is empty', async () => {
    vi.stubEnv('GH_TOKEN', '');
    vi.stubEnv('GITHUB_TOKEN', 'from-actions');

    expect(await resolveToken('/')).toBe('from-actions');
  });

  it('reads no token when there is none and gh is not installed', async () => {
    vi.stubEnv('GH_TOKEN', '');
    vi.stubEnv('GITHUB_TOKEN', '');
    vi.stubEnv('PATH', '');

    expect(await resolveToken('/')).toBeUndefined();
  });
});
