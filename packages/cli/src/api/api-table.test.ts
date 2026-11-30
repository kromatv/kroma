import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Project } from '../project';
import { ApiTable, describesRoutes } from './api-table';

let dir: string;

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
