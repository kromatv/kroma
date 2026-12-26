import { oneByOne } from '../../src/bench/one-by-one';
import { type Build, buildAt, buildHere, weigh } from './builds';
import { type BuildResult, inMillis, type Measured } from './result';
import { Stand } from './stand';
import type { Surface } from './surfaces';

/** What one call of the command measures. */
export interface Plan {
  readonly surfaces: readonly Surface[];
  /** A branch or a commit measured beside the working tree. */
  readonly ref: string | null;
  readonly only: string;
  readonly runs: number;
}

const INSTALLED: Build = { name: 'the installed app', dir: null };

async function buildsFor({ surfaces, ref }: Plan): Promise<Build[]> {
  if (surfaces.every(({ built }) => built)) {
    return Promise.all(ref ? [buildAt(ref), buildHere()] : [buildHere()]);
  }
  if (surfaces.length > 1 || ref) {
    throw new Error(
      'an installed app is measured alone, and compared with a file of what --json printed',
    );
  }
  return [INSTALLED];
}

/** Every build on one surface. The runs of the builds alternate, so what slows
 *  the computer for a while slows both, and their costs are counted at the best
 *  speed it had. */
async function measureOn(surface: Surface, builds: readonly Build[], plan: Plan) {
  const stand = new Stand(builds.map(({ dir }) => dir ?? ''));
  const venue = { stand, port: await stand.open() };
  const turns = Array.from({ length: plan.runs }, (_, turn) => turn + 1);
  const rounds = await oneByOne(turns, async (turn) => {
    const reports = await oneByOne([...builds.keys()], (build) =>
      surface.run(venue, { build, only: plan.only }),
    );
    console.error(`${surface.name}: run ${turn} of ${plan.runs}`);
    return reports;
  });
  stand.close();
  const fastest = Math.min(...rounds.flat().map(({ yardstick }) => yardstick));
  return builds.map((_, at): Measured => {
    const runs = rounds.flatMap((reports) => reports.slice(at, at + 1));
    return {
      surface: surface.name,
      runs: runs.map((run) => inMillis(run, fastest * surface.slower)),
    };
  });
}

/** Measures `plan`, and returns a result for each build: the one at `ref` first
 *  when there is one, then the working tree. */
export async function measure(plan: Plan): Promise<BuildResult[]> {
  const builds = await buildsFor(plan);
  const surfaces = await oneByOne(plan.surfaces, (surface) => measureOn(surface, builds, plan));
  return builds.map((build, at) => ({
    name: build.name,
    weight: build.dir === null ? null : weigh(build.dir),
    measured: surfaces.flatMap((measured) => measured.slice(at, at + 1)),
  }));
}
