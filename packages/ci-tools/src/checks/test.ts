import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { $ } from 'bun';
import { root } from '../root';
import { blobName, parseShard } from './shard';
import { mergeShards } from './vitest-merge';
import { codegen, COVERAGE, REPORTS, VITEST } from './vitest-run';

const SHARD_TIMEOUT = ['--testTimeout=15000'];

// The audit project compiles with the React Compiler, so it instruments the
// same sources a second time and its branch map carries the compiler's
// memo-cache guards. Merged in, those count as uncovered conditions on lines
// that hold no conditional, which caps every hooked kit file below what a test
// of its source can reach. Coverage is measured over the two resolution
// projects; the audit runs on its own.
const MEASURED = ['--project', 'web*', '--project', 'native*'];

async function shard(spec: string): Promise<void> {
  const { index, total } = parseShard(spec);
  await codegen();
  const blob = `--outputFile.blob=${join(REPORTS, blobName({ index, total }))}`;
  await $`${VITEST} run --reporter=default --reporter=blob ${blob} --shard=${index}/${total} ${MEASURED} ${COVERAGE} ${SHARD_TIMEOUT}`.cwd(
    root,
  );
}

async function vitest(args: string[]): Promise<void> {
  await codegen();
  await $`${VITEST} run ${args}`.cwd(root);
}

export async function main(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      shard: { type: 'string' },
      audit: { type: 'boolean', default: false },
      merge: { type: 'boolean', default: false },
      expect: { type: 'string' },
    },
  });
  if (values.shard !== undefined) {
    await shard(values.shard);
  } else if (values.audit) {
    await vitest(['--project', 'audit']);
  } else if (values.merge) {
    await mergeShards(values.expect === undefined ? undefined : Number(values.expect));
  } else {
    await vitest([]);
  }
}
