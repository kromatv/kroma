import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { summary } from '../github/actions';
import { root } from '../root';
import { runEach } from './cargo-runs';
import { scope, type TestPart } from './rust-scope';
import { on, type Workspace, withFeatures } from './rust-workspaces';

const partial = (ws: Workspace) => join(ws.dir, 'lcov.part.info');
const featuredPartial = (ws: Workspace) => join(ws.dir, 'lcov.features.info');
const NO_TEST_FILE = ['--ignore-filename-regex', '/tests/'];
const lcovTo = (path: string) => [...NO_TEST_FILE, '--lcov', '--output-path', path];

function joinReports(partials: readonly string[], report: string): void {
  const measured = partials.filter((at) => existsSync(at));
  const joined = measured.map((at) => readFileSync(at, 'utf8')).join('\n');
  writeFileSync(report, joined);
  for (const at of measured) {
    rmSync(at);
  }
  const files = joined.split('\n').filter((line) => line.startsWith('SF:')).length;
  summary(`### Rust tests\n\n${measured.length} run(s) measured, lcov: ${files} files`);
}

/** Tests every workspace of `list` under coverage, and joins the reports in `server/lcov.info`. */
export async function measuredTests(list: readonly Workspace[], part?: TestPart): Promise<void> {
  const report = join(root, 'server/lcov.info');
  const shipped = withFeatures(list);
  rmSync(report, { force: true });
  await runEach(
    { verb: 'test', args: (ws) => ['llvm-cov', ...scope(ws, part), ...lcovTo(partial(ws))] },
    list,
  );
  await runEach(
    {
      verb: 'test with features',
      args: (ws) => ['llvm-cov', ...scope(ws), ...on(ws), ...lcovTo(featuredPartial(ws))],
    },
    shipped,
  );
  joinReports([...list.map(partial), ...shipped.map(featuredPartial)], report);
}
