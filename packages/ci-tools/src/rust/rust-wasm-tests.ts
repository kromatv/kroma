import { join } from 'node:path';
import { $ } from 'bun';
import { summary } from '../github/actions';
import { oneByOne } from '../one-by-one';
import { root } from '../root';
import { cargoPasses } from './cargo-runs';
import { type ComponentRun, componentTable } from './rust-components';
import { on, SERVER, type Workspace } from './rust-workspaces';

const COMPONENT = 'wasm32-wasip2';
const RUNNER_CRATE = join(root, 'server/crates/kroma-wasm-test-runner');
const RUNNER_TARGET_DIR = join(root, 'target/wasm-test-runner');

async function buildRunner(): Promise<void> {
  console.log('\n=== kroma-wasm-test-runner');
  const built = await $`cargo build --profile wasm-test-runner --target-dir ${RUNNER_TARGET_DIR}`
    .cwd(RUNNER_CRATE)
    .nothrow();
  if (built.exitCode !== 0) {
    throw new Error('the wasm test runner did not build');
  }
}

async function componentRun(ws: Workspace): Promise<ComponentRun> {
  const started = performance.now();
  const passed = await cargoPasses(ws, [
    'test',
    '--target',
    COMPONENT,
    '--no-fail-fast',
    ...on(ws),
  ]);
  return { id: ws.id, seconds: (performance.now() - started) / 1000, passed };
}

/** Runs the tests of every module in `list` as a WebAssembly component. */
export async function componentTests(list: readonly Workspace[]): Promise<void> {
  const modules = list.filter((ws) => ws.id !== SERVER.id);
  if (modules.length === 0) {
    console.log('no module workspace to run as a component');
    return;
  }
  await buildRunner();
  const runs = await oneByOne(modules, componentRun);
  summary(`### Module tests as components\n\n${componentTable(runs)}`);
  const failed = runs.filter((run) => !run.passed).map((run) => run.id);
  if (failed.length > 0) {
    throw new Error(`the component run failed in: ${failed.join(', ')}`);
  }
}
