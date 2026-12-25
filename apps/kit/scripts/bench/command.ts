import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { changeReport, costReport } from './markdown';
import { measure } from './measure';
import { publish } from './publish';
import { type BuildResult, buildResult } from './result';
import { closeSurfaces, type Surface, SURFACES } from './surfaces';

const HELP = `bun run perf:ui [options]

  Mounts every component of the kit in a production build and says what each
  one costs to appear and to render again.

  --against <what>  report what changed since a branch, a commit, or a file
                    written by --save
  --on <surfaces>   where to measure, with commas (desktop,phone,tv)
${SURFACES.map(({ name, about }) => `                      ${name.padEnd(9)}${about}`).join('\n')}
  --only <words>    only the components whose id contains one of these words
  --runs <n>        runs of each build on each surface (5)
  --save <file>     keep the measurements, to compare with later
  --out <file>      write the report there as well
`;

const OPTIONS = {
  against: { type: 'string' },
  on: { type: 'string', default: 'desktop,phone,tv' },
  only: { type: 'string', default: '' },
  runs: { type: 'string', default: '5' },
  save: { type: 'string' },
  out: { type: 'string' },
  help: { type: 'boolean', default: false },
} as const;

function surfaceNamed(name: string): Surface {
  const found = SURFACES.find((surface) => surface.name === name);
  if (!found) {
    throw new Error(`--on ${name}: there is ${SURFACES.map((surface) => surface.name).join(', ')}`);
  }
  return found;
}

const savedRun = (path: string): BuildResult =>
  buildResult.parse(JSON.parse(readFileSync(path, 'utf8')));

const measureAll: typeof measure = async (plan) => {
  try {
    return await measure(plan);
  } finally {
    await closeSurfaces();
  }
};

/** Runs `bun run perf:ui` with `args`, and returns what it prints. */
export async function perfUi(args: string[]): Promise<string> {
  const { values } = parseArgs({ args, options: OPTIONS });
  if (values.help) {
    return HELP;
  }
  const saved = values.against && existsSync(values.against) ? [savedRun(values.against)] : [];
  const results = await measureAll({
    surfaces: values.on.split(',').map(surfaceNamed),
    ref: saved.length > 0 ? null : (values.against ?? null),
    only: values.only,
    runs: Number(values.runs),
  });
  return publish([...saved, ...results], { costReport, changeReport }, values);
}
