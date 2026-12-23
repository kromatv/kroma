import { $ } from 'bun';
import type { Workspace } from './workspace-scripts';

/** How one workspace's script ended. */
export interface Outcome {
  name: string;
  ok: boolean;
  seconds: number;
  output: string;
}

/** What the pool runs, and how many at a time. */
export interface PoolRun {
  script: string;
  jobs: number;
}

async function run(ws: Workspace, script: string): Promise<Outcome> {
  const started = performance.now();
  const result = await $`bun run ${script}`.cwd(ws.dir).quiet().nothrow();
  return {
    name: ws.name,
    ok: result.exitCode === 0,
    seconds: (performance.now() - started) / 1000,
    output: `${result.stdout.toString()}${result.stderr.toString()}`,
  };
}

function report({ name, ok, seconds, output }: Outcome): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${seconds.toFixed(1)}s)`);
  if (!ok) {
    console.log(output);
  }
}

/**
 * Runs one script in every workspace that has it, at most `jobs` at a time.
 * `bun run --filter '*'` starts every workspace at once, and thirty-six native
 * `tsc` processes on a four-core runner is what took the runner down.
 */
export async function pool(
  list: readonly Workspace[],
  { script, jobs }: PoolRun,
): Promise<Outcome[]> {
  const queue = [...list];
  const outcomes: Outcome[] = [];
  const worker = async (): Promise<void> => {
    const ws = queue.shift();
    if (!ws) {
      return;
    }
    const outcome = await run(ws, script);
    outcomes.push(outcome);
    report(outcome);
    await worker();
  };
  await Promise.all(Array.from({ length: Math.min(jobs, list.length) }, worker));
  return outcomes;
}
