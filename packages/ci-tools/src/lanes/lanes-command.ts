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
import { affected, type Reach, reach } from '../rust/rust-affected';
import { dependencyGraph } from '../rust/rust-graph';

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
  const matched = matchLanes(files);
  const verdict = event.kind === 'push' ? forPush(matched) : matched;

  if (values.lane !== undefined) {
    answerLane(verdict, values.lane);
    return;
  }

  const graph = dependencyGraph();
  const tests = testsOf(event, files);
  const jobs = reach(verdict.rust ? affected(files, graph) : [], graph);

  if (values.json) {
    const { shards: rust, components, audit } = jobs;
    console.log(JSON.stringify({ files, lanes: verdict, tests, rust, components, audit }, null, 2));
    return;
  }

  publishLanes(verdict, files);
  publishTests(verdict, tests);
  publishRust(jobs);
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

function publishRust({ shards, components, audit }: Reach): void {
  setOutput('rust_shards', JSON.stringify(shards));
  setOutput('components', components.length > 0);
  setOutput('components_only', components.join(','));
  setOutput('audit', audit.length > 0);
  setOutput('audit_only', audit.join(','));
  if (shards.length === 0 && audit.length === 0) {
    return;
  }
  const jobs = [
    ...shards.map((shard) => `- ${shard.name}: ${shard.workspaces.join(', ')}`),
    `- modules as components: ${components.join(', ') || 'none'}`,
    `- module audit: ${audit.join(', ') || 'none'}`,
  ];
  summary(`**Rust jobs**\n\n${jobs.join('\n')}`);
}
