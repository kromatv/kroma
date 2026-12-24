import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { oneByOne } from '../../src/bench/one-by-one';
import { type Checkout, checkoutAt, WORKING_TREE } from '../bench/builds';
import { closeSurfaces } from '../bench/surfaces';
import { devLoop } from './dev-loop';
import { changeReport, costReport } from './report';
import { type Benched, benched } from './result';
import { webBuild } from './web-build';

const HELP = `bun run perf:build [options]

  Builds the web client, opens it on its dev server from a clean start and
  saves a style of the kit, a style of a screen and a colour: how long each
  takes. The files are put back as they were.

  --against <what>  report what changed since a branch, a commit, or a file
                    written by --save
  --runs <n>        runs of each (3)
  --save <file>     keep the measurements, to compare with later
  --out <file>      write the report there as well
`;

const OPTIONS = {
  against: { type: 'string' },
  runs: { type: 'string', default: '3' },
  save: { type: 'string' },
  out: { type: 'string' },
  help: { type: 'boolean', default: false },
} as const;

async function measure(checkouts: readonly Checkout[], runs: number): Promise<Benched[]> {
  const turns = Array.from({ length: runs }, (_, turn) => turn + 1);
  const rounds = await oneByOne(turns, async (turn) => {
    const round = await oneByOne(checkouts, async ({ repo }) => ({
      ...(await webBuild(repo)),
      ...(await devLoop(repo)),
    }));
    console.error(`run ${turn} of ${runs}`);
    return round;
  });
  return checkouts.map(({ name }, at) => ({
    name,
    runs: rounds.flatMap((round) => round.slice(at, at + 1)),
  }));
}

const saved = (path: string): Benched => benched.parse(JSON.parse(readFileSync(path, 'utf8')));

async function measureWith(against: string | undefined, runs: number): Promise<Benched[]> {
  if (against && existsSync(against)) {
    return [saved(against), ...(await measure([WORKING_TREE], runs))];
  }
  const before = against ? [await checkoutAt(against)] : [];
  return measure([...before, WORKING_TREE], runs);
}

function reportOn([first, second]: readonly Benched[]): string {
  if (!first) {
    return '';
  }
  return second ? changeReport(first, second) : costReport(first);
}

function keep(path: string | undefined, content: string): void {
  if (path) {
    writeFileSync(path, content);
  }
}

/** Runs `bun run perf:build` with `args`, and returns what it prints. */
export async function perfBuild(args: string[]): Promise<string> {
  const { values } = parseArgs({ args, options: OPTIONS });
  if (values.help) {
    return HELP;
  }
  try {
    const results = await measureWith(values.against, Number(values.runs));
    const report = reportOn(results);
    keep(values.out, report);
    keep(values.save, JSON.stringify(results.at(-1)));
    return report;
  } finally {
    await closeSurfaces();
  }
}
