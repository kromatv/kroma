import { z } from 'zod';
import { type BenchReport, benchReport, type SceneCost } from '../../src/bench/report';
import { median } from '../../src/bench/run';

const weight = z.object({ js: z.number(), jsGzip: z.number(), css: z.number() });

/** What a build weighs, in bytes. */
export type Weight = z.infer<typeof weight>;

const measured = z.object({ surface: z.string(), runs: z.array(benchReport) });

/** One surface the bench ran on, and every run there, its costs in
 *  milliseconds. */
export type Measured = z.infer<typeof measured>;

/** Everything the bench knows about one build, as `--json` prints it. The
 *  weight is null for an app that was already installed. */
export const buildResult = z.object({
  name: z.string(),
  weight: weight.nullable(),
  measured: z.array(measured),
});

export type BuildResult = z.infer<typeof buildResult>;

/** What a component costs: one or the other of its two times. */
export type Cost = keyof Omit<SceneCost, 'id'>;

/** `run` with its costs in milliseconds, for a yardstick that takes `took`. */
export function inMillis(run: BenchReport, took: number): BenchReport {
  const scenes = run.scenes.map(({ id, mount, update }) => ({
    id,
    mount: mount * took,
    update: update * took,
  }));
  return { ...run, scenes };
}

/** What a component cost in each of `runs`. */
export const costsOf = (runs: readonly BenchReport[], id: string, cost: Cost): number[] =>
  runs.flatMap(({ scenes }) =>
    scenes.filter((scene) => scene.id === id).map((scene) => scene[cost]),
  );

/** The middle value of each cost over `runs`. */
export const middleCosts = (runs: readonly BenchReport[]): SceneCost[] =>
  (runs[0]?.scenes ?? []).map(({ id }) => ({
    id,
    mount: median(costsOf(runs, id, 'mount')),
    update: median(costsOf(runs, id, 'update')),
  }));

/** Whether every value of one list is below every value of the other: what two
 *  sets of runs of the same build almost never show. */
export function apart(before: readonly number[], after: readonly number[]): boolean {
  return Math.max(...before) < Math.min(...after) || Math.max(...after) < Math.min(...before);
}
