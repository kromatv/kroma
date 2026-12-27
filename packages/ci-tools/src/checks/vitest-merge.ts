import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { $ } from 'bun';
import { summary } from '../github/actions';
import { root } from '../root';
import { expectedBlobs, newestAttempts } from './shard';
import { codegen, COVERAGE, REPORTS, VITEST } from './vitest-run';

const ATTEMPTS = join(root, '.vitest-attempts');
const LCOV = join(root, 'coverage/lcov.info');

function gatherAttempts(): void {
  if (!existsSync(ATTEMPTS)) {
    return;
  }
  mkdirSync(REPORTS, { recursive: true });
  const artifacts = newestAttempts(readdirSync(ATTEMPTS));
  const folders = artifacts.length > 0 ? artifacts : ['.'];
  for (const folder of folders) {
    cpSync(join(ATTEMPTS, folder), REPORTS, { recursive: true });
  }
}

function requireBlobs(total: number): void {
  const missing = expectedBlobs(total).filter((name) => !existsSync(join(REPORTS, name)));
  if (missing.length > 0) {
    throw new Error(`missing shard report(s): ${missing.join(', ')}`);
  }
}

async function mergeReports(): Promise<string> {
  const run = await $`${VITEST} run --merge-reports=${REPORTS} ${COVERAGE}`.cwd(root).nothrow();
  if (run.exitCode !== 0) {
    throw new Error(`vitest --merge-reports exited ${run.exitCode}`);
  }
  if (!existsSync(LCOV)) {
    throw new Error(`merge wrote no ${LCOV}`);
  }
  return run.stdout.toString();
}

function summarize(output: string): string {
  const files = readFileSync(LCOV, 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('SF:')).length;
  const table = output
    .split('\n')
    .filter((line) => /^(Statements|Branches|Functions|Lines)\s*:/.test(line));
  return ['### Unit tests', '', '```', ...table, '```', '', `lcov: ${files} files`].join('\n');
}

/** Joins the newest attempt of every shard into one report, refusing to when one of `total` is missing. */
export async function mergeShards(total: number | undefined): Promise<void> {
  gatherAttempts();
  if (total !== undefined) {
    requireBlobs(total);
  }
  await codegen();
  summary(summarize(await mergeReports()));
}
