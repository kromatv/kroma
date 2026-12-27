import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from './unstarted';

const shell = vi.hoisted((): { commands: string[] } => ({ commands: [] }));

vi.mock('bun', () => ({
  $: async (text: TemplateStringsArray, ...values: unknown[]) => {
    shell.commands.push(String.raw({ raw: text }, ...values));
  },
}));

const LOST = 'The job was not acquired by Runner of type hosted even after multiple attempts';
const RESTART = 'gh api --method POST repos/kromatv/kroma/actions/runs/500/rerun-failed-jobs';

const iphone = { id: 71, name: 'Mobile .ipa', conclusion: 'cancelled', runner_id: 0 };
const android = { id: 72, name: 'Mobile Android', conclusion: 'success', runner_id: 9 };

const finished = {
  id: 500,
  run_number: 40,
  run_attempt: 1,
  workflow_id: 6,
  event: 'push',
  head_branch: 'main',
};

interface Github {
  jobs: (typeof iphone)[];
  annotation?: string;
  runs?: { run_number: number; event: string; conclusion: string | null }[];
}

let page: string[];

function github({ jobs, annotation = LOST, runs = [] }: Github): void {
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('/annotations')) {
      return Response.json([{ message: null }, { message: annotation }]);
    }
    return Response.json(url.includes('/jobs?') ? { jobs } : { workflow_runs: runs });
  });
}

function ended(run: Partial<typeof finished> = {}): void {
  const payload = join(mkdtempSync(join(tmpdir(), 'ended-')), 'event.json');
  writeFileSync(payload, JSON.stringify({ workflow_run: { ...finished, ...run } }));
  vi.stubEnv('GITHUB_EVENT_PATH', payload);
}

beforeEach(() => {
  shell.commands = [];
  page = [];
  vi.spyOn(console, 'log').mockImplementation((line: string) => {
    page.push(line);
  });
  vi.stubEnv('GITHUB_REPOSITORY', 'kromatv/kroma');
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
  ended();
});

describe('unstarted', () => {
  it('starts again the jobs that GitHub never gave a runner', async () => {
    github({
      jobs: [android, iphone],
      runs: [{ run_number: 40, event: 'push', conclusion: 'failure' }],
    });

    await main();

    expect(shell.commands).toEqual([RESTART]);
    expect(page.join('\n')).toContain('Mobile .ipa');
    expect(page.join('\n')).not.toContain('Mobile Android');
  });

  it('leaves a run alone when its failure is a real one', async () => {
    github({ jobs: [android, { ...iphone, conclusion: 'failure', runner_id: 8 }] });

    await main();

    expect(shell.commands).toEqual([]);
  });

  it('leaves alone a job cancelled for another reason before it had a runner', async () => {
    github({ jobs: [iphone], annotation: 'The run was canceled by @someone.' });

    await main();

    expect(shell.commands).toEqual([]);
  });

  it('leaves the jobs to a newer run, which builds the same change', async () => {
    github({ jobs: [iphone], runs: [{ run_number: 41, event: 'push', conclusion: null }] });

    await main();

    expect(shell.commands).toEqual([]);
    expect(page.join('\n')).toContain('newer run');
  });

  it('does not count on a newer run that was cancelled', async () => {
    github({ jobs: [iphone], runs: [{ run_number: 41, event: 'push', conclusion: 'cancelled' }] });

    await main();

    expect(shell.commands).toEqual([RESTART]);
  });

  it('does not count on the pull request of a fork, whose branch is named main too', async () => {
    github({ jobs: [iphone], runs: [{ run_number: 41, event: 'pull_request', conclusion: null }] });

    await main();

    expect(shell.commands).toEqual([RESTART]);
  });

  it('starts again the lost jobs of a pull request', async () => {
    github({
      jobs: [iphone],
      runs: [{ run_number: 40, event: 'pull_request', conclusion: 'failure' }],
    });
    ended({ event: 'pull_request', head_branch: 'fix/subtitles' });

    await main();

    expect(shell.commands).toEqual([RESTART]);
  });

  it('leaves the jobs of a pull request to the run of its next push', async () => {
    github({ jobs: [iphone], runs: [{ run_number: 41, event: 'pull_request', conclusion: null }] });
    ended({ event: 'pull_request', head_branch: 'fix/subtitles' });

    await main();

    expect(shell.commands).toEqual([]);
    expect(page.join('\n')).toContain('newer run');
  });

  it('starts them again three times at most', async () => {
    github({ jobs: [iphone] });

    ended({ run_attempt: 3 });
    await main();
    ended({ run_attempt: 4 });
    await main();

    expect(shell.commands).toEqual([RESTART]);
    expect(page.join('\n')).toContain('::warning::');
  });
});
