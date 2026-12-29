import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { summary } from '../github/actions';
import { root } from '../root';
import { cargoInServer } from './cargo-in-server';
import { scope, type TestPart } from './rust-scope';

const NO_TEST_FILE = ['--ignore-filename-regex', '/tests/'];

function filesIn(report: string): number {
  const lines = existsSync(report) ? readFileSync(report, 'utf8').split('\n') : [];
  return lines.filter((line) => line.startsWith('SF:')).length;
}

/** Tests the server, or one part of it, under coverage, with the report in `server/lcov.info`. */
export async function measuredTests(part?: TestPart): Promise<void> {
  const report = join(root, 'server/lcov.info');
  rmSync(report, { force: true });
  await cargoInServer([
    'llvm-cov',
    ...scope(part),
    ...NO_TEST_FILE,
    '--lcov',
    '--output-path',
    report,
  ]);
  summary(`### Rust tests\n\nlcov: ${filesIn(report)} files`);
}
