import { parseArgs } from 'node:util';
import { affectedTests } from '../affected/affected-tests';
import { trackedTree } from '../affected/tree';
import { shardsFor } from '../checks/shard';
import { setOutput, summary } from '../github/actions';
import { type Changed, changedFiles, orAll } from '../github/changed-files';
import { type Event, readEvent, readRepo, readRun } from '../github/event';
import { lastSuccess } from '../github/last-success';
import { root } from '../root';
import { forPush, LANE_NAMES, type LaneName, matchLanes } from './lanes';
import { affected, type Shard, shards, shardsOnMain } from '../rust/rust-affected';
import { dependencyGraph } from '../rust/rust-graph';
import { type Leg, moduleLegs } from './module-legs';

type Verdict = ReturnType<typeof matchLanes>;

const LANES: ReadonlySet<string> = new Set(LANE_NAMES);

const isLane = (value: string): value is LaneName => LANES.has(value);

export async function main(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      base: { type: 'string', default: 'origin/main' },
      lane: { type: 'string' },
      json: { type: 'boolean', default: false },
    },
  });

  const event = readEvent();
  const files = await filesOf(event, values.base);
  const verdict = event.kind === 'push' ? forPush(files) : matchLanes(files);

  if (values.lane !== undefined) {
    answerLane(verdict, values.lane);
    return;
  }

  const tests = testsOf(event, files);
  const { crates, rust } = rustOf(event, files, verdict);
  const modules = moduleLegs({ files, crates });

  if (values.json) {
    console.log(JSON.stringify({ files, lanes: verdict, tests, rust, modules }, null, 2));
    return;
  }

  publishLanes(verdict, files);
  publishTests(verdict, tests);
  publishRust(rust);
  publishModules(modules);
}

async function filesOf(event: Event, base: string): Promise<Changed> {
  if (event.kind !== 'push') {
    return changedFiles(event, readRepo, base);
  }
  return orAll(async () => {
    const before = await lastSuccess(readRepo(), readRun());
    if (before === null) {
      return 'all';
    }
    summary(`Everything since \`${before.slice(0, 9)}\`, the last run here that passed.\n`);
    return changedFiles({ ...event, before }, readRepo, base);
  });
}

/** What a pull request can affect. Anything else runs the whole suite, which is where a test the
 *  selection missed shows up. */
const testsOf = (event: Event, files: Changed): Changed =>
  event.kind === 'pull_request' || event.kind === 'local'
    ? affectedTests(files, trackedTree(root))
    : 'all';

function rustOf(event: Event, files: Changed, verdict: Verdict) {
  const graph = verdict.rust ? dependencyGraph() : {};
  const crates = affected(files, graph);
  return { crates, rust: event.kind === 'push' ? shardsOnMain(crates, graph) : shards(crates) };
}

function answerLane(verdict: Verdict, lane: string): void {
  if (!isLane(lane)) {
    throw new Error(`unknown lane '${lane}'`);
  }
  console.log(String(verdict[lane]));
  process.exitCode = verdict[lane] ? 0 : 1;
}

function publishLanes(verdict: Verdict, files: Readonly<Changed>): void {
  for (const name of LANE_NAMES) {
    setOutput(name, verdict[name]);
  }
  const on = LANE_NAMES.filter((name) => verdict[name]);
  const count = files === 'all' ? 'every file' : `${files.length} file(s)`;
  summary(`**Lanes** (${count} changed): ${on.length > 0 ? on.join(', ') : 'none'}`);
}

function publishTests(verdict: Verdict, tests: Readonly<Changed>): void {
  const total = shardsFor(tests);
  setOutput('test_total', total);
  setOutput('test_shards', JSON.stringify(Array.from({ length: total }, (_, i) => i + 1)));
  if (verdict.code) {
    const count = tests === 'all' ? 'every file' : `${tests.length} file(s)`;
    summary(`**Unit tests**: ${count} on ${total} machine(s)`);
  }
}

function publishRust(jobs: readonly Shard[]): void {
  setOutput('rust_shards', JSON.stringify(jobs));
  summarize(
    'Rust jobs',
    jobs.map(({ name }) => name),
  );
}

function publishModules(legs: readonly Leg[]): void {
  setOutput('modules', legs.length > 0);
  setOutput('module_legs', JSON.stringify(legs));
  summarize('kromatv/modules on this SDK', legs);
}

function summarize(title: string, names: readonly string[]): void {
  if (names.length > 0) {
    summary(`**${title}**: ${names.join(', ')}`);
  }
}
