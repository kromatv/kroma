import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MODULE_SCHEMA_VERSION } from '@kromatv/registry';
import { afterEach, describe, expect, it } from 'vitest';
import { findProjects, type Project } from '../project';
import { repoRoot } from '../scaffold/versions';
import { digest, LOCK, lockMigrations, migrationProblems } from './migrations';

const NOTES = 'CREATE TABLE notes (id TEXT PRIMARY KEY);\n';
const NOTES_SHA256 = 'fb0d6c3e1a4f73f44a3603eca86f5d95866b0bc2ff44807da8487fb78997a93a';

let dir = '';

function moduleWith(files: Record<string, string>): Project {
  dir = mkdtempSync(join(tmpdir(), 'kroma-migrations-'));
  const manifest = {
    schemaVersion: MODULE_SCHEMA_VERSION,
    id: 'tv.acme.notes',
    name: 'Notes',
    version: '0.1.0',
  };
  writeFileSync(join(dir, 'module.json'), JSON.stringify(manifest));
  mkdirSync(join(dir, 'migrations'));
  for (const [name, sql] of Object.entries(files)) {
    writeFileSync(join(dir, 'migrations', name), sql);
  }
  const [project] = findProjects([], dir);
  if (!project) {
    throw new Error('the scratch module did not open');
  }
  return project;
}

function migration(name: string): string {
  return join(dir, 'migrations', name);
}

afterEach(() => {
  if (dir) {
    rmSync(dir, { recursive: true, force: true });
  }
  dir = '';
});

describe('digest', () => {
  it('hashes a file the same whichever line endings it was checked out with', () => {
    const unix = Buffer.from(NOTES);
    const windows = Buffer.from(NOTES.replaceAll('\n', '\r\n'));

    const hashes = [digest(unix), digest(windows)];

    expect(hashes).toEqual([NOTES_SHA256, NOTES_SHA256]);
  });
});

describe('lockMigrations', () => {
  it('locks every migration in number order, in the layout sha256sum writes', () => {
    const project = moduleWith({ '0002_tags.sql': 'SELECT 1;\n', '0001_notes.sql': NOTES });

    const locked = lockMigrations(project);

    expect(locked).toEqual(['0001_notes.sql', '0002_tags.sql']);
    expect(readFileSync(migration(LOCK), 'utf8')).toBe(
      `${NOTES_SHA256}  0001_notes.sql\n${digest(Buffer.from('SELECT 1;\n'))}  0002_tags.sql\n`,
    );
  });

  it('adds a new migration and leaves the line of one that changed as it was', () => {
    const project = moduleWith({ '0001_notes.sql': NOTES });
    lockMigrations(project);
    writeFileSync(migration('0001_notes.sql'), 'CREATE TABLE notes (id TEXT, body TEXT);\n');
    writeFileSync(migration('0002_tags.sql'), 'SELECT 1;\n');

    const locked = lockMigrations(project);

    expect(locked).toEqual(['0002_tags.sql']);
    expect(readFileSync(migration(LOCK), 'utf8')).toContain(`${NOTES_SHA256}  0001_notes.sql\n`);
  });

  it('writes no lock for a module with no migrations folder', () => {
    const project = moduleWith({});
    rmSync(join(dir, 'migrations'), { recursive: true });

    const locked = lockMigrations(project);

    expect(locked).toEqual([]);
    expect(migrationProblems(project)).toEqual([]);
  });
});

describe('migrationProblems', () => {
  it('passes a folder whose every migration is locked and unchanged', () => {
    const project = moduleWith({ '0001_notes.sql': NOTES, 'README.md': 'notes' });
    lockMigrations(project);

    const problems = migrationProblems(project);

    expect(problems).toEqual([]);
  });

  it('refuses a locked migration that changed, and says to add a new file instead', () => {
    const project = moduleWith({ '0001_notes.sql': NOTES });
    lockMigrations(project);
    writeFileSync(migration('0001_notes.sql'), 'CREATE TABLE notes (id TEXT, body TEXT);\n');

    const [problem] = migrationProblems(project);

    expect(problem).toContain(
      'tv.acme.notes: migrations/0001_notes.sql changed after it was locked',
    );
    expect(problem).toContain('a new file, migrations/0002_<name>.sql');
  });

  it('refuses a locked migration that is gone', () => {
    const project = moduleWith({ '0001_notes.sql': NOTES, '0002_tags.sql': 'SELECT 1;\n' });
    lockMigrations(project);
    rmSync(migration('0002_tags.sql'));

    const problems = migrationProblems(project);

    expect(problems).toEqual([
      'tv.acme.notes: migrations/0002_tags.sql is locked but gone. A migration that shipped is never removed: undo what it did in a new file, migrations/0002_<name>.sql',
    ]);
  });

  it('names a migration the lock does not name yet, and the command that locks it', () => {
    const project = moduleWith({ '0001_notes.sql': NOTES });

    const problems = migrationProblems(project);

    expect(problems).toEqual([
      'tv.acme.notes: migrations/0001_notes.sql is not locked yet: `kroma check --fix` locks it',
    ]);
  });
});

describe('the modules in this repository', () => {
  it('have every migration locked and unchanged since', () => {
    const root = repoRoot(import.meta.dirname) ?? '';

    const problems = findProjects([], root).flatMap(migrationProblems);

    expect(problems).toEqual([]);
  });
});
