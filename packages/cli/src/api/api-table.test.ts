import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Project } from '../project';
import { ApiTable, describesRoutes, readApiTable } from './api-table';
import { fakeCargo } from './fake-cargo.fixture';

let dir: string;

const KROMA = '[package]\nname = "kroma-notes"\n\n[dependencies]\nkroma = "0.1"\n';

const SCAN = { name: 'scan', method: 'POST', path: '/scan' };

function project(cargo: string, bin: string | null = 'kroma-notes'): Project {
  const server = join(dir, 'server');
  mkdirSync(server, { recursive: true });
  writeFileSync(join(server, 'Cargo.toml'), cargo);
  return {
    dir,
    manifest: { schemaVersion: 3, id: 'tv.acme.notes', name: 'Notes', version: '0.1.0' },
    server: { dir: server, crate: 'kroma-notes', bin, features: [] },
    ui: null,
  };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-api-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('describesRoutes', () => {
  it('is true for a component built on the kroma crate', () => {
    const notes = project(
      '[package]\nname = "kroma-notes"\n\n[dependencies]\nkroma = { path = "../kroma" }\n',
    );

    expect(describesRoutes(notes)).toBe(true);
  });

  it('is false for a component on the older SDK crates', () => {
    const notes = project(
      '[package]\nname = "kroma-notes"\n\n[dependencies]\nkroma-module-sdk = "0.1"\n',
    );

    expect(describesRoutes(notes)).toBe(false);
  });

  it('is false for a library module, which runs nothing', () => {
    const notes = project(
      '[package]\nname = "kroma-notes"\n\n[dependencies]\nkroma = "0.1"\n',
      null,
    );

    expect(describesRoutes(notes)).toBe(false);
  });
});

describe('ApiTable', () => {
  it('reads a table from before a route carried parameters', () => {
    const table = ApiTable.parse({ routes: [{ name: 'scan', method: 'POST', path: '/scan' }] });

    expect(table.routes[0]?.params).toEqual([]);
    expect(table.types).toEqual({});
  });

  it('refuses a route whose path does not start at the module root', () => {
    const parsed = ApiTable.safeParse({ routes: [{ name: 'scan', method: 'POST', path: 'scan' }] });

    expect(parsed.success).toBe(false);
  });
});

describe('readApiTable', () => {
  it('runs the binary with --api in its crate, building into the target dir given', async () => {
    const notes = project(KROMA);
    const ran = fakeCargo(dir, { stdout: JSON.stringify({ routes: [SCAN] }) });

    const table = await readApiTable(notes, '/build/kmod');

    expect(table).toEqual({ routes: [{ ...SCAN, params: [] }], types: {} });
    expect(ran()).toEqual([
      realpathSync(join(dir, 'server')),
      '/build/kmod',
      'run',
      '--quiet',
      '--bin',
      'kroma-notes',
      '--',
      '--api',
    ]);
  });

  it('says what cargo printed when the binary does not build', async () => {
    const notes = project(KROMA);
    fakeCargo(dir, { stderr: 'error[E0425]: cannot find value `x`\n', exitCode: 101 });

    const read = readApiTable(notes, '/build/kmod');

    await expect(read).rejects.toThrow(
      'tv.acme.notes: could not read its routes\nerror[E0425]: cannot find value `x`',
    );
  });

  it('refuses a route table larger than it will parse', async () => {
    const notes = project(KROMA);
    fakeCargo(dir, { stdout: ' '.repeat(4 * 1024 * 1024 + 1) });

    const read = readApiTable(notes, '/build/kmod');

    await expect(read).rejects.toThrow('its route table is larger than 4194304 bytes');
  });

  it('refuses a library module, which has no binary to ask', async () => {
    const notes = project(KROMA, null);

    const read = readApiTable(notes, '/build/kmod');

    await expect(read).rejects.toThrow('tv.acme.notes: no binary to ask for its routes');
  });
});
