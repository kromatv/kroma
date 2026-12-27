import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PUBLIC_NAME } from '@kromatv/module-sdk/shared';
import { compareRaw } from '@kromatv/registry';
import { z } from 'zod';
import { exec } from '../exec';
import { findProjects, workingDir } from '../project';
import { style } from '../style';

const CHANGELOG = 'CHANGELOG.md';
const SECTION = /^## (\S+)$/m;

const Dependencies = z.record(z.string(), z.string()).default({});
const Dependent = z.object({ dependencies: Dependencies, devDependencies: Dependencies });
const Installed = z.object({ version: z.string() });

const sdkDir = (cwd: string) => join(cwd, 'node_modules', PUBLIC_NAME);

function rangeIn(cwd: string): string {
  const path = join(cwd, 'package.json');
  const read = existsSync(path) ? Dependent.parse(JSON.parse(readFileSync(path, 'utf8'))) : null;
  const range = read?.dependencies[PUBLIC_NAME] ?? read?.devDependencies[PUBLIC_NAME];
  if (range === undefined) {
    throw new Error(`no ${PUBLIC_NAME} in ${path}: run this where the module depends on it`);
  }
  return range;
}

function installedVersion(cwd: string): string {
  const path = join(sdkDir(cwd), 'package.json');
  if (!existsSync(path)) {
    throw new Error(`${PUBLIC_NAME} is not installed here: run \`bun install\` first`);
  }
  return Installed.parse(JSON.parse(readFileSync(path, 'utf8'))).version;
}

/** The sections of `changelog` about a release later than `version`. */
export function changesSince(changelog: string, version: string): string {
  return changelog
    .split(/^(?=## )/m)
    .filter((section) => {
      const release = SECTION.exec(section)?.[1];
      return release !== undefined && compareRaw(release, version) > 0;
    })
    .join('')
    .trim();
}

function changesHere(cwd: string, version: string): string {
  const path = join(sdkDir(cwd), CHANGELOG);
  return existsSync(path) ? changesSince(readFileSync(path, 'utf8'), version) : '';
}

function tell(changes: string, { cwd, notes }: { cwd: string; notes: string | undefined }): void {
  if (changes !== '') {
    console.log(`\n${changes}\n`);
  }
  if (notes !== undefined) {
    writeFileSync(resolve(cwd, notes), `${changes}\n`);
  }
}

async function contractsRefreshed(cwd: string): Promise<boolean> {
  const syncs = await Promise.all(
    findProjects([], cwd).map(({ dir }) =>
      exec('bun', ['x', 'kroma', 'point', 'sync'], { cwd: dir }),
    ),
  );
  return syncs.every(({ exitCode }) => exitCode === 0);
}

export interface UpgradeOptions {
  /** A version of the SDK, or the npm tag that names one. */
  to: string;
  /** A file to write what changed to, such as the text of a pull request. */
  notes?: string | undefined;
  cwd?: string;
}

/** `kroma upgrade`: installs another version of the SDK, says what changed for
 *  a module since the one it had, then refreshes the pinned contracts and
 *  checks the module, both with the version just installed. */
export async function upgradeCommand(options: UpgradeOptions): Promise<number> {
  const { to, notes } = options;
  const cwd = workingDir(options);
  const pinned = /^\d/.test(rangeIn(cwd));
  const from = installedVersion(cwd);

  const add = ['add', ...(pinned ? ['--exact'] : []), `${PUBLIC_NAME}@${to}`];
  const { exitCode } = await exec('bun', add, { cwd });
  if (exitCode !== 0) {
    return exitCode;
  }
  const now = installedVersion(cwd);
  if (now === from) {
    console.log(`${PUBLIC_NAME} is already ${now}`);
    return 0;
  }
  console.log(`\n${style.green('upgraded')} ${PUBLIC_NAME} ${from} -> ${now}`);
  tell(changesHere(cwd, from), { cwd, notes });

  const refreshed = await contractsRefreshed(cwd);
  const checked = await exec('bun', ['x', 'kroma', 'check'], { cwd });
  return refreshed ? checked.exitCode : 1;
}
