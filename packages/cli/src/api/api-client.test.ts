import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Project } from '../project';
import { API_CLIENT, writeApiClient } from './api-client';
import type { ApiTable } from './api-table';
import { clientSource } from './client-source';
import { fakeCargo } from './fake-cargo.fixture';

const KROMA = '[package]\nname = "kroma-notes"\n\n[dependencies]\nkroma = "0.1"\n';

const TABLE: ApiTable = {
  routes: [{ name: 'scan', method: 'POST', path: '/scan', params: [] }],
  types: {},
};

let dir: string;

function project(cargo: string): Project {
  const server = join(dir, 'server');
  mkdirSync(server, { recursive: true });
  writeFileSync(join(server, 'Cargo.toml'), cargo);
  mkdirSync(join(dir, 'ui', 'src'), { recursive: true });
  return {
    dir,
    manifest: { schemaVersion: 3, id: 'tv.acme.notes', name: 'Notes', version: '0.1.0' },
    server: { dir: server, crate: 'kroma-notes', bin: 'kroma-notes', features: [] },
    ui: { dir: join(dir, 'ui'), entry: join(dir, 'ui', 'src', 'module.tsx') },
  };
}

function client(): string {
  return join(dir, 'ui', API_CLIENT);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-api-client-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('writeApiClient', () => {
  it('writes the client of the routes the server declares, and says where', async () => {
    const notes = project(KROMA);
    fakeCargo(dir, { stdout: JSON.stringify(TABLE) });

    const written = await writeApiClient(notes, join(dir, 'target'));

    expect(written).toBe(client());
    expect(readFileSync(client(), 'utf8')).toBe(clientSource(TABLE, '@kromatv/sdk'));
  });

  it('leaves a client that already matches the routes alone', async () => {
    const notes = project(KROMA);
    writeFileSync(client(), clientSource(TABLE, '@kromatv/sdk'));
    fakeCargo(dir, { stdout: JSON.stringify(TABLE) });

    const written = await writeApiClient(notes, join(dir, 'target'));

    expect(written).toBeNull();
  });

  it('writes nothing for a server that declares no routes', async () => {
    const notes = project(KROMA);
    fakeCargo(dir, { stdout: JSON.stringify({ routes: [] }) });

    const written = await writeApiClient(notes, join(dir, 'target'));

    expect(written).toBeNull();
    expect(existsSync(client())).toBe(false);
  });

  it('asks nothing of a server on the older SDK crates', async () => {
    const notes = project(
      '[package]\nname = "kroma-notes"\n\n[dependencies]\nkroma-module-sdk = "0.1"\n',
    );
    const ran = fakeCargo(dir, {});

    const written = await writeApiClient(notes, join(dir, 'target'));

    expect(written).toBeNull();
    expect(ran()).toEqual([]);
  });

  it('asks nothing of a module with no front end to write the client into', async () => {
    const notes = { ...project(KROMA), ui: null };
    const ran = fakeCargo(dir, {});

    const written = await writeApiClient(notes, join(dir, 'target'));

    expect(written).toBeNull();
    expect(ran()).toEqual([]);
  });
});
