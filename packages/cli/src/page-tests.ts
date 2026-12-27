import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { exec } from './exec';
import type { Project } from './project';
import { CLI_ROOT } from './scaffold/versions';

const PRESET = 'testing/vitest.js';
const OWN_CONFIG = /^vitest\.config\.[cm]?[jt]s$/;
const TEST_FILE = /\.test\.tsx?$/;

const PAGE_TEST_PACKAGES = ['@testing-library/react', 'jsdom', 'react-dom', 'vitest'];

const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

function hasPageTests({ ui }: Project): boolean {
  const src = ui === null ? null : join(ui.dir, 'src');
  return (
    src !== null &&
    existsSync(src) &&
    readdirSync(src, { recursive: true, encoding: 'utf8' }).some((file) => TEST_FILE.test(file))
  );
}

function missingFrom(cwd: string): string[] {
  const { resolve } = createRequire(join(cwd, 'package.json'));
  const installed = (name: string) => {
    try {
      resolve(`${name}/package.json`);
      return true;
    } catch {
      return false;
    }
  };
  return PAGE_TEST_PACKAGES.filter((name) => !installed(name));
}

export interface PageTests {
  /** The words a test's name must hold one of; none runs them all. */
  names: readonly string[];
  cwd: string;
  /** The package this CLI came in, which carries the host the tests run against. */
  sdk?: string;
}

function vitestArgs(folders: readonly string[], { names, cwd, sdk = CLI_ROOT }: PageTests) {
  const own = readdirSync(cwd).some((file) => OWN_CONFIG.test(file));
  return [
    'x',
    'vitest',
    'run',
    ...folders,
    ...(own ? [] : ['--config', join(sdk, PRESET)]),
    ...(names.length > 0
      ? ['--testNamePattern', names.map(escaped).join('|'), '--passWithNoTests']
      : []),
  ];
}

/** Runs the page tests of `projects` and tells whether they passed. The host
 *  they run against comes with the published SDK, so inside the KROMA
 *  repository, where `bun run test` runs them, there is nothing to do here. */
export async function pageTestsPass(
  projects: readonly Project[],
  tests: PageTests,
): Promise<boolean> {
  const { cwd, sdk = CLI_ROOT } = tests;
  const tested = projects.filter(hasPageTests);
  if (tested.length === 0 || !existsSync(join(sdk, PRESET))) {
    return true;
  }
  const missing = missingFrom(cwd);
  if (missing.length > 0) {
    console.error(`the page tests need ${missing.join(', ')}: bun add -d ${missing.join(' ')}`);
    return false;
  }
  const folders = tested.map(({ dir }) => relative(cwd, join(dir, 'ui')));
  const { exitCode } = await exec('bun', vitestArgs(folders, tests), { cwd });
  return exitCode === 0;
}
