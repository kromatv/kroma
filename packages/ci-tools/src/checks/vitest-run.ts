import { join } from 'node:path';
import { $ } from 'bun';
import { root } from '../root';

/** Where each shard leaves its blob, and where the merge reads them all. */
export const REPORTS = join(root, '.vitest-reports');

export const VITEST = join(root, 'node_modules/.bin/vitest');

export const COVERAGE = [
  '--coverage',
  '--coverage.reporter=lcov',
  '--coverage.reporter=text-summary',
];

/** Writes the generated files the suite imports. */
export async function codegen(): Promise<void> {
  await $`bun run test:codegen`.cwd(root);
}
