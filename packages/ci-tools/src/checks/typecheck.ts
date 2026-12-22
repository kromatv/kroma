import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { pool } from './workspace-pool';
import { workspacesWith } from './workspace-scripts';

function positive(value: string): number {
  const jobs = Number(value);
  if (!Number.isInteger(jobs) || jobs < 1) {
    throw new Error(`--jobs must be a positive integer`);
  }
  return jobs;
}

export async function main(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      jobs: { type: 'string', default: String(availableParallelism()) },
      script: { type: 'string', default: 'typecheck' },
    },
  });
  const { script } = values;
  const jobs = positive(values.jobs);

  const list = workspacesWith(script);
  console.log(`${script}: ${list.length} workspace(s), ${jobs} at a time`);
  const outcomes = await pool(list, { script, jobs });
  const failed = outcomes.filter((outcome) => !outcome.ok).map((outcome) => outcome.name);
  if (failed.length > 0) {
    throw new Error(`${script} failed in: ${failed.join(', ')}`);
  }
}
