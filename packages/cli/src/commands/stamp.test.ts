import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { put } from '../module-files.fixture';
import { packBundle } from '../bundle/pack';
import type { Catalog } from '../bundle/catalog';
import { readBundles, toEntries } from '../bundle/read';
import { stampCommand } from './stamp';

let dir: string;

function moduleAt(id: string, version: string): string {
  const project = join(dir, 'modules', id);
  mkdirSync(project, { recursive: true });
  const manifest = { schemaVersion: 3, id, name: id, version, library: true };
  writeFileSync(join(project, 'module.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return project;
}

function out(): string {
  return join(dir, 'dist', 'modules');
}

async function pack(dirs: readonly string[]): Promise<number> {
  for (const project of dirs) {
    const manifest = JSON.parse(readFileSync(join(project, 'module.json'), 'utf8'));
    packBundle({
      project: { dir: project, manifest, server: null, ui: null },
      binPath: null,
      feDir: null,
      outDir: out(),
    });
  }
  return 0;
}

async function publish(edit: (entry: Catalog['modules'][number]) => void = () => undefined) {
  await pack([join(dir, 'modules', 'tv.acme.notes')]);
  const modules = toEntries(readBundles(out()), () => '');
  modules.forEach(edit);
  const path = join(dir, 'catalog.json');
  put(path, { schema: 2, modules });
  rmSync(out(), { recursive: true });
  return path;
}

function olderBytes(entry: Catalog['modules'][number]): void {
  entry.artifacts = entry.artifacts.map((a) => ({ ...a, contentHash: 'older bytes' }));
}

function packedVersion(): string | undefined {
  return readBundles(out())[0]?.manifest.version;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-stamp-'));
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('stampCommand', () => {
  it('builds a module whose manifest is behind at its published version, and stamps nothing when its bytes did not move', async () => {
    moduleAt('tv.acme.notes', '0.3.4');
    const catalog = await publish();
    moduleAt('tv.acme.notes', '0.3.1');

    const stamps = await stampCommand({ dirs: [], published: catalog, cwd: dir, build: pack });

    expect(stamps).toEqual([]);
    expect(packedVersion()).toBe('0.3.4');
  });

  it('gives a module whose bytes moved the next version and builds it again', async () => {
    moduleAt('tv.acme.notes', '0.3.4');
    const catalog = await publish(olderBytes);
    const build = vi.fn(pack);

    const stamps = await stampCommand({ dirs: [], published: catalog, cwd: dir, build });

    expect(stamps).toMatchObject([
      { id: 'tv.acme.notes', from: '0.3.4', to: '0.3.5', commits: null },
    ]);
    expect(build).toHaveBeenCalledTimes(2);
    expect(packedVersion()).toBe('0.3.5');
  });

  it('keeps a later version written in module.json by hand', async () => {
    moduleAt('tv.acme.notes', '0.3.4');
    const catalog = await publish(olderBytes);
    moduleAt('tv.acme.notes', '1.0.0');

    const stamps = await stampCommand({ dirs: [], published: catalog, cwd: dir, build: pack });

    expect(stamps).toEqual([]);
    expect(packedVersion()).toBe('1.0.0');
  });

  it('puts every manifest back as it was written, even when a build fails', async () => {
    const project = moduleAt('tv.acme.notes', '0.3.4');
    const catalog = await publish((entry) => {
      entry.version = '0.3.9';
    });
    const written = readFileSync(join(project, 'module.json'), 'utf8');

    const stamping = stampCommand({
      dirs: [],
      published: catalog,
      cwd: dir,
      build: () => Promise.reject(new Error('cargo build failed')),
    });

    await expect(stamping).rejects.toThrow('cargo build failed');
    expect(readFileSync(join(project, 'module.json'), 'utf8')).toBe(written);
  });
});
