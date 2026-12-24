import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { $ } from 'bun';
import { root } from '../root';
import { blobName, parseShard } from './shard';
import { mergeShards } from './vitest-merge';
import { codegen, COVERAGE, REPORTS, VITEST } from './vitest-run';

const SHARD_TIMEOUT = ['--testTimeout=15000'];

async function shard(spec: string): Promise<void> {
  const { index, total } = parseShard(spec);
  await codegen();
  const blob = `--outputFile.blob=${join(REPORTS, blobName({ index, total }))}`;
  await $`${VITEST} run --reporter=default --reporter=blob ${blob} --shard=${index}/${total} ${COVERAGE} ${SHARD_TIMEOUT}`.cwd(
    root,
  );
}

async function whole(): Promise<void> {
  await codegen();
  await $`${VITEST} run`.cwd(root);
}

export async function main(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      shard: { type: 'string' },
      merge: { type: 'boolean', default: false },
      expect: { type: 'string' },
    },
  });
  if (values.shard !== undefined) {
    await shard(values.shard);
  } else if (values.merge) {
    await mergeShards(values.expect === undefined ? undefined : Number(values.expect));
  } else {
    await whole();
  }
}
