import { readFileSync } from 'node:fs';
import { $ } from 'bun';
import { z } from 'zod';
import { summary, warning } from '../github/actions';
import { githubGet } from '../github/changed-files';
import { type Repo, readRepo } from '../github/event';

const NO_RUNNER = 'was not acquired by Runner';
const LAST_ATTEMPT = 4;

const Ended = z.object({
  workflow_run: z.object({
    id: z.number().int(),
    run_number: z.number().int(),
    run_attempt: z.number().int(),
    workflow_id: z.number().int(),
    event: z.string(),
    head_branch: z.string().nonempty(),
  }),
});

const Job = z.object({ id: z.number().int(), name: z.string(), conclusion: z.string().nullable() });

const Jobs = z.object({ jobs: z.array(Job) });

const Annotations = z.array(z.object({ message: z.string().nullable() }));

const Runs = z.object({
  workflow_runs: z.array(
    z.object({
      run_number: z.number().int(),
      event: z.string(),
      conclusion: z.string().nullable(),
    }),
  ),
});

type EndedRun = z.infer<typeof Ended>['workflow_run'];

function readEnded(): EndedRun {
  const path = z.string().nonempty().parse(process.env.GITHUB_EVENT_PATH);
  const payload: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return Ended.parse(payload).workflow_run;
}

async function hadNoRunner(repo: Repo, job: z.infer<typeof Job>): Promise<boolean> {
  const notes = Annotations.parse(await githubGet(repo, `/check-runs/${job.id}/annotations`));
  return notes.some((note) => note.message?.includes(NO_RUNNER));
}

async function unstarted(repo: Repo, run: EndedRun): Promise<string[]> {
  const { jobs } = Jobs.parse(await githubGet(repo, `/actions/runs/${run.id}/jobs?per_page=100`));
  const cancelled = jobs.filter((job) => job.conclusion === 'cancelled');
  const lost = await Promise.all(cancelled.map((job) => hadNoRunner(repo, job)));
  return cancelled.filter((_, index) => lost[index]).map((job) => job.name);
}

const PULL_REQUEST = 'pull_request';

async function overtaken(repo: Repo, run: EndedRun): Promise<boolean> {
  const branch = encodeURIComponent(run.head_branch);
  const { workflow_runs } = Runs.parse(
    await githubGet(
      repo,
      `/actions/workflows/${run.workflow_id}/runs?branch=${branch}&per_page=20`,
    ),
  );
  return workflow_runs.some(
    (other) =>
      other.run_number > run.run_number &&
      (run.event === PULL_REQUEST || other.event !== PULL_REQUEST) &&
      other.conclusion !== 'cancelled',
  );
}

/**
 * `bun run ci unstarted`: starts again the jobs of the run that just ended
 * which GitHub gave up on before a runner took them.
 */
export async function main(): Promise<void> {
  const repo = readRepo();
  const run = readEnded();
  const names = await unstarted(repo, run);
  if (names.length === 0) {
    summary('Every job of the run had a runner.');
    return;
  }
  const listed = names.map((name) => `- ${name}`).join('\n');
  if (await overtaken(repo, run)) {
    summary(`GitHub never started these, and a newer run builds them:\n\n${listed}`);
    return;
  }
  if (run.run_attempt >= LAST_ATTEMPT) {
    warning(`GitHub never started ${names.join(', ')}, after ${run.run_attempt} attempts`);
    return;
  }
  await $`gh api --method POST repos/${repo.slug}/actions/runs/${run.id}/rerun-failed-jobs`;
  summary(`GitHub never started these, so they start again:\n\n${listed}`);
}
