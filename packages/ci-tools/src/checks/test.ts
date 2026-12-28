import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { $ } from 'bun';
import { affectedTests } from '../affected/affected-tests';
import { trackedTree } from '../affected/tree';
import { changedFiles } from '../github/changed-files';
import { readRepo } from '../github/event';
import { root } from '../root';
import { blobName, parseShard } from './shard';
import { mergeShards } from './vitest-merge';
import { codegen, COVERAGE, REPORTS, VITEST } from './vitest-run';

const SHARD_TIMEOUT = ['--testTimeout=15000'];

/** The test files what changed since `base` can affect, none to run them all. */
async function chosen(base: string | undefined): Promise<string[]> {
  if (base === undefined) {
    return [];
  }
  const tests = affectedTests(
    await changedFiles({ kind: 'local' }, readRepo, base),
    trackedTree(root),
  );
  return tests === 'all' ? [] : tests;
}

async function shard(spec: string, tests: readonly string[]): Promise<void> {
  const { index, total } = parseShard(spec);
  await codegen();
  const blob = `--outputFile.blob=${join(REPORTS, blobName({ index, total }))}`;
  await $`${VITEST} run --reporter=default --reporter=blob ${blob} --shard=${index}/${total} ${COVERAGE} ${SHARD_TIMEOUT} ${tests}`.cwd(
    root,
  );
}

async function suite(tests: readonly string[]): Promise<void> {
  await codegen();
  await $`${VITEST} run ${tests}`.cwd(root);
}

export async function main(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      shard: { type: 'string' },
      merge: { type: 'boolean', default: false },
      expect: { type: 'string' },
      since: { type: 'string' },
    },
  });
  if (values.shard !== undefined) {
    await shard(values.shard, await chosen(values.since));
  } else if (values.merge) {
    await mergeShards(values.expect === undefined ? undefined : Number(values.expect));
  } else {
    await suite(await chosen(values.since));
  }
}
