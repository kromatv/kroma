import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Project } from '../project';
import { DevMigrations } from './dev-migrations';
import { lockMigrations } from './migrations';

const KEPT = { throwaway: false };
const THROWAWAY = { throwaway: true };

let project: Project;

const write = (name: string, sql: string) =>
  writeFileSync(join(project.dir, 'migrations', name), sql);

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-dev-migrations-'));
  const manifest = { id: 'tv.acme.notes', name: 'Notes', version: '0.1.0' };
  project = { dir, manifest, server: null, ui: null };
  mkdirSync(join(dir, 'migrations'));
  write('0001_notes.sql', 'CREATE TABLE notes (id TEXT);');
  lockMigrations(project);
});

afterEach(() => rmSync(project.dir, { recursive: true, force: true }));

describe('DevMigrations', () => {
  it('has nothing to say of a module without a migrations folder', () => {
    rmSync(join(project.dir, 'migrations'), { recursive: true });
    const migrations = new DevMigrations(project, KEPT);

    expect(() => migrations.verify()).not.toThrow();
    expect(migrations.installed()).toEqual([]);
  });

  it('refuses to build with a new file the lock does not name', () => {
    write('0002_pinned.sql', 'ALTER TABLE notes ADD COLUMN pinned INTEGER;');

    expect(() => new DevMigrations(project, KEPT).verify()).toThrow(
      'migrations/0002_pinned.sql is not locked yet: `kroma check --fix` locks it',
    );
  });

  it('says once that a file changed after the server ran it', () => {
    const migrations = new DevMigrations(project, THROWAWAY);
    expect(migrations.installed()).toEqual([]);

    write('0001_notes.sql', 'CREATE TABLE notes (id TEXT, body TEXT);');
    const said = migrations.installed();

    expect(said).toEqual([
      expect.stringMatching(/already ran migrations\/0001_notes\.sql.*start it again$/),
    ]);
    expect(migrations.installed()).toEqual([]);
  });

  it('points at an uninstall on a server that outlives the run', () => {
    const migrations = new DevMigrations(project, KEPT);
    migrations.installed();

    write('0001_notes.sql', 'CREATE TABLE notes (id TEXT, body TEXT);');

    expect(migrations.installed()[0]).toContain('uninstall the module there');
  });
});
