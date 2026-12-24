import { z } from 'zod';

const Need = z.object({
  result: z.enum(['success', 'failure', 'cancelled', 'skipped', 'abandoned']),
  outputs: z.record(z.string(), z.string()).default({}),
});

/** The `needs` context as `toJSON(needs)` hands it to a job. */
export const Needs = z.record(z.string(), Need);
export type Needs = z.infer<typeof Needs>;

/** Each gated job's lane, by job id: the `lanes` output that decides whether it runs. */
export const LaneOf = z.record(z.string(), z.string().nonempty());
export type LaneOf = z.infer<typeof LaneOf>;

interface Gate {
  job: string;
  lane: string;
  need: Needs[string] | undefined;
  flag: string | undefined;
}

function blocker({ job, lane, need, flag }: Gate): string | null {
  if (!need) {
    return `${job} is not in needs`;
  }
  if (flag === undefined) {
    return `${job}'s lane '${lane}' is not a lanes output`;
  }
  if (need.result === 'success') {
    return null;
  }
  if (need.result !== 'skipped') {
    return `${job} ended ${need.result}`;
  }
  return flag === 'true' ? `${job} was skipped with lane '${lane}' on` : null;
}

/**
 * Why the one required check is red, a line per job, or nothing when the run
 * may merge. A job may be skipped only because `lanes` turned its lane off: a
 * `lanes` that did not succeed, or a skip with the lane on, blocks, where a
 * skipped required check alone reports as a pass.
 */
export function blockers(needs: Needs, laneOf: LaneOf): string[] {
  const lanes = needs.lanes;
  if (lanes?.result !== 'success') {
    return [`lanes ended ${lanes?.result ?? 'missing'}`];
  }

  const unlisted = Object.keys(needs)
    .filter((job) => job !== 'lanes' && !(job in laneOf))
    .map((job) => `${job} has no lane`);
  const blocked = Object.entries(laneOf).flatMap(
    ([job, lane]) => blocker({ job, lane, need: needs[job], flag: lanes.outputs[lane] }) ?? [],
  );
  return [...unlisted, ...blocked];
}
