import type { ReleasePlan } from './release';
import type { Decisions } from './release-decision';

type Reported = Pick<Decisions, 'stale' | 'errors'> & { plan: ReleasePlan };

function sayPlan({ publish, unchanged, carried, withdrawn }: ReleasePlan): void {
  const lines = [
    ...publish.map((r) => `publish  ${r.tag}  (${r.reason === 'new' ? 'new' : 'update'})`),
    ...unchanged.map((id) => `unchanged ${id}`),
    ...carried.map((id) => `carried  ${id} (not built in this run)`),
    ...withdrawn.map((id) => `withdrawn ${id} (its source is gone)`),
  ];
  for (const line of lines) {
    console.log(`  ${line}`);
  }
}

function sayStale(stale: readonly string[], verdict: string): void {
  if (stale.length === 0) {
    return;
  }
  console.warn(`\n${stale.length} module(s) changed without a version bump, NOT published:\n`);
  for (const module of stale) {
    console.warn(`  ! ${module}\n`);
  }
  console.warn(verdict);
}

function sayErrors(errors: readonly string[]): void {
  if (errors.length === 0) {
    return;
  }
  console.error(`\n${errors.length} module(s) cannot be released:\n`);
  for (const error of errors) {
    console.error(`  x ${error}\n`);
  }
}

/** Prints what a release does with each module, and answers whether it may go
 *  on: an error always stops it, and under `strict` so does a bundle that
 *  changed at a published version. */
export function report(
  { plan, stale, errors }: Reported,
  { strict }: { strict: boolean },
): boolean {
  sayPlan(plan);
  sayStale(
    stale,
    strict
      ? '  --strict: treating unbumped modules as a failure.'
      : '  The ready modules above still ship. Build these with `kroma stamp` to release them.',
  );
  sayErrors(errors);
  return errors.length === 0 && !(strict && stale.length > 0);
}
