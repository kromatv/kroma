import { z } from 'zod';
import { githubGet } from './changed-files';
import type { Repo, Run } from './event';

const RUNS_LOOKED_AT = 100;

const Runs = z.object({
  workflow_runs: z.array(
    z.object({
      run_number: z.number().int(),
      event: z.string(),
      head_sha: z.string().regex(/^[0-9a-f]{40}$/),
    }),
  ),
});

/**
 * The commit of the newest run before `run`, of the same workflow on the same
 * branch, that passed, or null when none did. A pull request does not count: a
 * fork's own `main` carries the branch name too.
 */
export async function lastSuccess(repo: Repo, run: Run): Promise<string | null> {
  const { workflow_runs } = Runs.parse(
    await githubGet(
      repo,
      `/actions/workflows/${run.workflow}/runs?branch=${encodeURIComponent(run.branch)}&status=success&per_page=${RUNS_LOOKED_AT}`,
    ),
  );
  const passed = workflow_runs.find(
    (earlier) => earlier.run_number < run.number && earlier.event !== 'pull_request',
  );
  return passed ? passed.head_sha : null;
}
