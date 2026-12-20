import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ModuleDiagnostic, TestModule, TestSpecification } from 'vitest/node';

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
 * The modules of `ran` that failed, once each. A run's result also lists
 * modules of earlier runs, so only `ran` is read.
 */
export function failedModules(
  result: Pick<RunOutcome, 'testModules'>,
  ran: readonly Pick<TestSpecification, 'moduleId'>[],
): string[] {
  const ids = new Set(ran.map((spec) => spec.moduleId));
  const failed = result.testModules
    .filter((module) => ids.has(module.moduleId) && !module.ok())
    .map((module) => module.moduleId);
  return [...new Set(failed)];
}

/** The modules of `ran` that failed, one per line, then any unhandled error; empty when all passed. */
export function failures(
  result: RunOutcome,
  ran: readonly Pick<TestSpecification, 'moduleId'>[],
): string {
  const unhandled = result.unhandledErrors.length > 0 ? ['an unhandled error'] : [];
  return [...failedModules(result, ran), ...unhandled].join('\n');
}

type Timing = Pick<
  ModuleDiagnostic,
  'environmentSetupDuration' | 'prepareDuration' | 'collectDuration' | 'setupDuration' | 'duration'
>;

export interface TimedOutcome {
  testModules: readonly (Pick<TestModule, 'moduleId' | 'ok'> & { diagnostic(): Timing })[];
  unhandledErrors: readonly unknown[];
}

const secondsOf = (timing: Timing) =>
  (timing.environmentSetupDuration +
    timing.prepareDuration +
    timing.collectDuration +
    timing.setupDuration +
    timing.duration) /
  1000;

/**
 * The seconds each passing module of `ran` took, setup and imports included.
 * A run with an unhandled error times nothing: the error belongs to no one
 * module, so none of them is known to pass on its own.
 */
export function passingSeconds(
  result: TimedOutcome,
  ran: readonly Pick<TestSpecification, 'moduleId'>[],
): Map<string, number> {
  if (result.unhandledErrors.length > 0) {
    return new Map();
  }
  const ids = new Set(ran.map((spec) => spec.moduleId));
  const passing = result.testModules.filter((module) => ids.has(module.moduleId) && module.ok());
  return new Map(passing.map((module) => [module.moduleId, secondsOf(module.diagnostic())]));
}

/** The seconds `tests` take one after the other, or undefined when one of them has no time. */
export function secondsFor(
  times: ReadonlyMap<string, number>,
  tests: readonly string[],
): number | undefined {
  let total = 0;
  for (const test of tests) {
    const seconds = times.get(test);
    if (seconds === undefined) {
      return undefined;
    }
    total += seconds;
  }
  return total;
}
