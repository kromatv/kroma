import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CORE_DEFINER, fileProblems, PointsFile } from '@kromatv/registry';
import { CLI_ROOT, repoRoot } from './scaffold/versions';

/** Where a module keeps its contract files: its own source and its pins. */
export const POINTS_DIR = 'points';

const CORE_IN_REPO = join('server', 'crates', 'kroma', POINTS_DIR, `${CORE_DEFINER}.json`);

/** A contract file as read: the file when it is valid, and what is wrong
 *  with it otherwise. `text` is kept so a pin is a byte-for-byte copy. */
export interface ReadContract {
  path: string;
  text: string;
  file: PointsFile | null;
  problems: string[];
}

function issues(path: string, error: { issues: { path: PropertyKey[]; message: string }[] }) {
  return error.issues.map(
    (i) => `${path}: ${i.path.map(String).join('.') || '(file)'}: ${i.message}`,
  );
}

/** Reads and checks the contract in `text`, named `path` in what it reports. */
export function parseContract(path: string, text: string): ReadContract {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { path, text, file: null, problems: [`${path}: not valid JSON`] };
  }
  const read = PointsFile.safeParse(raw);
  if (!read.success) {
    return { path, text, file: null, problems: issues(path, read.error) };
  }
  const problems = fileProblems(read.data).map((p) => `${path}: ${p}`);
  return { path, text, file: problems.length > 0 ? null : read.data, problems };
}

export function readContract(path: string): ReadContract {
  return parseContract(path, readFileSync(path, 'utf8'));
}

/** Every contract file a module holds, keyed by the definer its name gives. */
export function contractsOf(moduleDir: string): Map<string, ReadContract> {
  const dir = join(moduleDir, POINTS_DIR);
  if (!existsSync(dir)) {
    return new Map();
  }
  const names = readdirSync(dir).filter((name) => name.endsWith('.json'));
  return new Map(
    names.map((name) => [name.slice(0, -'.json'.length), readContract(join(dir, name))]),
  );
}

/** The files of `contracts` that read and checked clean, by definer. */
export function filesOf(contracts: ReadonlyMap<string, ReadContract>): Map<string, PointsFile> {
  const files = new Map<string, PointsFile>();
  for (const [definer, read] of contracts) {
    if (read.file) {
      files.set(definer, read.file);
    }
  }
  return files;
}

/** Where the definer's own contract file is: in this repository when the
 *  module is in it, else the copy the SDK shipped. `null` when neither has it. */
export function sourcePath(definer: string, cwd: string): string | null {
  const repo = repoRoot(cwd);
  const inRepo =
    definer === CORE_DEFINER
      ? join(repo ?? '', CORE_IN_REPO)
      : join(repo ?? '', 'modules', definer, POINTS_DIR, `${definer}.json`);
  const shipped = join(CLI_ROOT, POINTS_DIR, `${definer}.json`);
  return [repo ? inRepo : null, shipped].find((path) => path !== null && existsSync(path)) ?? null;
}
