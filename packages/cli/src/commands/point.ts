import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { type Change, compat, type PointsFile, pointName } from '@kromatv/registry';
import {
  contractsOf,
  parseContract,
  POINTS_DIR,
  type ReadContract,
  readContract,
  sourcePath,
} from '../point-files';
import { openProject, workingDir } from '../project';
import { style } from '../style';
import { publishedContract } from './published-contract';

export interface PointAddOptions {
  definer: string;
  /** A path or an https URL to take the file from, instead of this repository,
   *  the SDK or the definer's published bundle. */
  from?: string;
  cwd?: string;
}

async function fetchText(from: string, cwd: string): Promise<string> {
  if (from.startsWith('https://')) {
    const response = await fetch(from);
    if (!response.ok) {
      throw new Error(`${from}: ${response.status} ${response.statusText}`);
    }
    return response.text();
  }
  return readFileSync(isAbsolute(from) ? from : resolve(cwd, from), 'utf8');
}

async function sourceOf(definer: string, cwd: string): Promise<ReadContract | null> {
  const path = sourcePath(definer, cwd);
  return path ? readContract(path) : publishedContract(definer);
}

async function askedFor({ definer, from }: PointAddOptions, cwd: string): Promise<ReadContract> {
  if (from) {
    return parseContract(from, await fetchText(from, cwd));
  }
  const source = await sourceOf(definer, cwd);
  if (!source) {
    throw new Error(
      `no contract for ${definer} here, in the SDK or in the catalog: pass --from <path|url>`,
    );
  }
  return source;
}

/** The `contributes` and `consumes` entries a module pastes into its manifest
 *  to speak each point of `file`, and the `ui` entry that fills each slot. */
export function manifestEntries(file: PointsFile): string[] {
  const points = Object.entries(file.points).flatMap(([local, point]) => {
    const name = pointName(file.definer, local);
    const id = point.answers === 'named' ? ', "id": "<your id>"' : '';
    return [
      `contributes: { "point": "${name}", "version": ${point.version}${id} }`,
      `consumes:    { "point": "${name}", "version": "^${point.version}" }`,
    ];
  });
  const slots = Object.keys(file.slots ?? {}).map(
    (local) => `ui:          { "${file.definer}/${local}": [{ "id": "<your id>" }] }`,
  );
  return [...points, ...slots];
}

function checked(read: ReadContract, definer: string): PointsFile {
  if (!read.file) {
    throw new Error(read.problems.join('\n'));
  }
  if (read.file.definer !== definer) {
    throw new Error(`${read.path} is the contract of ${read.file.definer}, not ${definer}`);
  }
  return read.file;
}

/** `kroma point add <definer>`: pins a copy of the definer's contract in
 *  `points/`, and prints the manifest entries that speak its points. */
export async function pointAdd(options: PointAddOptions): Promise<number> {
  const cwd = workingDir(options);
  const project = openProject(cwd);
  if (options.definer === project.manifest.id) {
    throw new Error(
      `${options.definer} is this module: its points/${options.definer}.json is the source`,
    );
  }
  const source = await askedFor(options, cwd);
  const file = checked(source, options.definer);
  mkdirSync(join(cwd, POINTS_DIR), { recursive: true });
  writeFileSync(join(cwd, POINTS_DIR, `${options.definer}.json`), source.text);
  console.log(`${style.green('pinned')} ${POINTS_DIR}/${options.definer}.json from ${source.path}`);
  console.log('\nAdd what this module speaks to module.json:');
  for (const line of manifestEntries(file)) {
    console.log(`  ${line}`);
  }
  return 0;
}

export interface PointSyncOptions {
  /** Take a breaking refresh too, and print the majors the manifest moves to. */
  major?: boolean;
  cwd?: string;
}

function majorMoves(pin: PointsFile, source: PointsFile): string[] {
  return Object.entries(pin.points).flatMap(([local, point]) => {
    const now = source.points[local];
    return now && now.version !== point.version
      ? [
          `${pointName(pin.definer, local)}: version ${point.version} -> ${now.version} in module.json`,
        ]
      : [];
  });
}

function refusal(pin: PointsFile, broken: readonly Change[], moves: readonly string[]): string {
  const what = [...broken.map((c) => `${c.at} ${c.what}`), ...moves].join('; ');
  return `${pin.definer}: the refresh is breaking (${what}); pass --major to take it`;
}

interface Refresh {
  pin: ReadContract;
  source: ReadContract;
  options: PointSyncOptions;
}

function syncOne({ pin, source, options }: Refresh): string | null {
  if (!pin.file || !source.file || pin.text === source.text) {
    return null;
  }
  const broken = compat(pin.file, source.file).filter((c) => c.level === 'breaking');
  const moves = majorMoves(pin.file, source.file);
  if (options.major !== true && (broken.length > 0 || moves.length > 0)) {
    return refusal(pin.file, broken, moves);
  }
  writeFileSync(pin.path, source.text);
  console.log(`${style.green('synced')} ${pin.path}`);
  for (const move of moves) {
    console.log(`  ${move}`);
  }
  return null;
}

function refreshProblems(refresh: Refresh): string[] {
  const refused = syncOne(refresh);
  return [...refresh.pin.problems, ...refresh.source.problems, ...(refused ? [refused] : [])];
}

/** `kroma point sync`: refreshes every pinned contract from its definer, and
 *  refuses a refresh that would break this module unless `major` is set. */
export async function pointSync(options: PointSyncOptions): Promise<number> {
  const cwd = workingDir(options);
  const { id } = openProject(cwd).manifest;
  const contracts = [...contractsOf(cwd)];
  const sources = await Promise.all(
    contracts.map(async ([definer]) => (definer === id ? null : sourceOf(definer, cwd))),
  );
  const problems = contracts.flatMap(([, pin], at) => {
    const source = sources[at];
    return source ? refreshProblems({ pin, source, options }) : pin.problems;
  });
  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }
  return problems.length > 0 ? 1 : 0;
}
