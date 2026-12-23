import { afterEach, describe, expect, it, vi } from 'vitest';
import { readRun } from './event';
import { lastSuccess } from './last-success';

vi.mock('bun', () => ({ $: vi.fn() }));

const repo = { slug: 'kromatv/kroma', token: 'token' };
const run = { workflow: 'ci.yml', branch: 'main', number: 30 };
const sha = (c: string) => c.repeat(40);

const passed = (...workflow_runs: { run_number: number; event: string; head_sha: string }[]) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ workflow_runs })),
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('lastSuccess', () => {
  it('is the newest run before this one', async () => {
    passed(
      { run_number: 29, event: 'push', head_sha: sha('b') },
      { run_number: 28, event: 'push', head_sha: sha('a') },
    );

    expect(await lastSuccess(repo, run)).toBe(sha('b'));
  });

  it('is not this run, whose first attempt passed, nor one after it', async () => {
    passed(
      { run_number: 31, event: 'push', head_sha: sha('d') },
      { run_number: 30, event: 'push', head_sha: sha('c') },
      { run_number: 29, event: 'push', head_sha: sha('b') },
    );

    expect(await lastSuccess(repo, run)).toBe(sha('b'));
  });

  it('is null when only a pull request passed', async () => {
    passed({ run_number: 29, event: 'pull_request', head_sha: sha('f') });

    expect(await lastSuccess(repo, run)).toBeNull();
  });
});

describe('readRun', () => {
  const env = {
    GITHUB_WORKFLOW_REF: 'kromatv/kroma/.github/workflows/ci.yml@refs/heads/main',
    GITHUB_REF_NAME: 'main',
    GITHUB_RUN_NUMBER: '30',
  };

  it('names the workflow file, the branch and the run', () => {
    expect(readRun(env)).toEqual(run);
  });

  it('refuses a reference that names no workflow file', () => {
    expect(() => readRun({ ...env, GITHUB_WORKFLOW_REF: 'ci.yml' })).toThrow();
  });
});
