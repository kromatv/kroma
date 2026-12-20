import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { TestModule, TestSpecification } from 'vitest/node';

/** The directory of the nearest `package.json` above `file`, or `root` when there is none below it. */
export function packageOf(
  root: string,
  file: string,
  exists: (path: string) => boolean = existsSync,
): string {
  let dir = dirname(file);
  while (dir.startsWith(`${root}/`) && !exists(join(dir, 'package.json'))) {
    dir = dirname(dir);
  }
  return dir.startsWith(`${root}/`) ? dir : root;
}

export interface RunOutcome {
  testModules: readonly Pick<TestModule, 'moduleId' | 'ok'>[];
  unhandledErrors: readonly unknown[];
}

/**
 * The modules of `ran` that failed, one per line; empty when every one passed.
 * A run's result also lists modules of earlier runs, so only `ran` is read.
 */
export function failures(
  result: RunOutcome,
  ran: readonly Pick<TestSpecification, 'moduleId'>[],
): string {
  const ids = new Set(ran.map((spec) => spec.moduleId));
  const failed = result.testModules
    .filter((module) => ids.has(module.moduleId) && !module.ok())
    .map((module) => module.moduleId);
  const unhandled = result.unhandledErrors.length > 0 ? ['an unhandled error'] : [];
  return [...new Set(failed), ...unhandled].join('\n');
}
