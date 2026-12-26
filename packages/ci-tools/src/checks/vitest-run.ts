import { join } from 'node:path';
import { $ } from 'bun';
import { root } from '../root';

/** Where each shard leaves its blob, and where the merge reads them all. */
export const REPORTS = join(root, '.vitest-reports');

export const VITEST = join(root, 'node_modules/.bin/vitest');

/** Without the cache on disk: a project given a module while another one is still writing it
 *  there never learns its source map, and the file is counted a second time, at the wrong lines. */
export const COVERAGE = [
  '--coverage',
  '--fsModuleCache=false',
  '--coverage.reporter=lcov',
  '--coverage.reporter=text-summary',
];

/** Writes the generated files the suite imports. */
export async function codegen(): Promise<void> {
  await $`bun run test:codegen`.cwd(root);
}
