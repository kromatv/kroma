import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Project } from '../project';
import { byCodeUnit } from '../sort';

/** The file in a module's `migrations/` that pins every migration it names. */
export const LOCK = 'migrations.lock';

/** The sha256 a `migrations.lock` line holds for a file: over its text, with
 *  Windows line endings read as Unix ones, as the `migrations!()` macro reads it. */
export function digest(bytes: Buffer): string {
  const text = bytes.toString('utf8').replaceAll('\r\n', '\n');
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function readLock(text: string): Map<string, string> {
  const locked = new Map<string, string>();
  for (const line of text.split('\n')) {
    const at = line.indexOf('  ');
    if (at > 0) {
      locked.set(line.slice(at + 2), line.slice(0, at));
    }
  }
  return locked;
}

function formatLock(locked: ReadonlyMap<string, string>): string {
  return [...locked]
    .sort(([a], [b]) => byCodeUnit(a, b))
    .map(([name, hash]) => `${hash}  ${name}\n`)
    .join('');
}

interface Folder {
  dir: string;
  files: string[];
  locked: Map<string, string>;
}

function folderOf(project: Pick<Project, 'dir'>): Folder | null {
  const dir = join(project.dir, 'migrations');
  if (!existsSync(dir)) {
    return null;
  }
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort(byCodeUnit);
  const lock = join(dir, LOCK);
  const locked = existsSync(lock)
    ? readLock(readFileSync(lock, 'utf8'))
    : new Map<string, string>();
  return { dir, files, locked };
}

function lockedProblem(folder: Folder, name: string, hash: string): string | null {
  const next = `migrations/${String(folder.files.length + 1).padStart(4, '0')}_<name>.sql`;
  const path = join(folder.dir, name);
  if (!existsSync(path)) {
    return `migrations/${name} is locked but gone. A migration that shipped is never removed: undo what it did in a new file, ${next}`;
  }
  if (digest(readFileSync(path)) !== hash) {
    return `migrations/${name} changed after it was locked. A migration that shipped is never edited: put the change in a new file, ${next}, and lock it with \`kroma check --fix\`. If ${name} never shipped, drop its line from migrations/${LOCK} first`;
  }
  return null;
}

/** What a module's `migrations/` gets wrong against its lock: a locked file
 *  that changed or is gone, and a file the lock does not name yet. */
export function migrationProblems(project: Project): string[] {
  const folder = folderOf(project);
  if (!folder) {
    return [];
  }
  const problems = [...folder.locked].flatMap(([name, hash]) => {
    const problem = lockedProblem(folder, name, hash);
    return problem === null ? [] : [problem];
  });
  for (const name of folder.files.filter((file) => !folder.locked.has(file))) {
    problems.push(`migrations/${name} is not locked yet: \`kroma check --fix\` locks it`);
  }
  return problems.map((problem) => `${project.manifest.id}: ${problem}`);
}

/** Locks every migration the lock does not name yet, and never one it already
 *  names: a locked file that changed stays a problem. Returns what it locked. */
export function lockMigrations(project: Pick<Project, 'dir'>): string[] {
  const folder = folderOf(project);
  const added = folder?.files.filter((name) => !folder.locked.has(name)) ?? [];
  if (!folder || added.length === 0) {
    return [];
  }
  for (const name of added) {
    folder.locked.set(name, digest(readFileSync(join(folder.dir, name))));
  }
  writeFileSync(join(folder.dir, LOCK), formatLock(folder.locked));
  return added;
}
