import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type CreateOptions, createCommand } from './create';

let dir = '';

function plain(): string {
  dir = mkdtempSync(join(tmpdir(), 'kroma-create-'));
  return dir;
}

function repo(): string {
  dir = mkdtempSync(join(tmpdir(), 'kroma-create-repo-'));
  mkdirSync(join(dir, 'server'), { recursive: true });
  mkdirSync(join(dir, 'modules'), { recursive: true });
  writeFileSync(
    join(dir, 'server', 'Cargo.toml'),
    '[package]\nname = "kroma-server"\nversion = "1.2.3"\n',
  );
  writeFileSync(join(dir, 'rust-toolchain.toml'), '[toolchain]\nchannel = "1.99.0"\n');
  writeFileSync(join(dir, 'package.json'), '{ "name": "kroma" }\n');
  return dir;
}

function create(cwd: string, over: CreateOptions = {}): Promise<number> {
  return createCommand({ id: 'tv.acme.notes', yes: true, install: false, cwd, ...over });
}

function tree(at: string): string[] {
  return readdirSync(at, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name).slice(at.length + 1))
    .sort();
}

function json(at: string, rel: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(at, rel), 'utf8'));
}

function printed(): string {
  return vi
    .mocked(console.log)
    .mock.calls.map((call) => call.join(' '))
    .join('\n');
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  if (dir) {
    rmSync(dir, { recursive: true, force: true });
  }
  dir = '';
});

describe('createCommand outside a checkout', () => {
  it('writes a page, a component and everything that packs them', async () => {
    const cwd = plain();

    await create(cwd);

    expect(tree(join(cwd, 'tv.acme.notes'))).toEqual([
      '.cargo/config.toml',
      '.gitignore',
      'README.md',
      'icon.svg',
      'locales/en.json',
      'locales/fr.json',
      'module.json',
      'package.json',
      'rust-toolchain.toml',
      'server/Cargo.toml',
      'server/src/lib.rs',
      'server/src/main.rs',
      'tsconfig.json',
      'ui/src/NotesPage.tsx',
      'ui/src/module.tsx',
      'ui/src/schemas.ts',
    ]);
  });

  it('leaves out the page for a component alone, and everything npm for it too', async () => {
    const cwd = plain();

    await create(cwd, { kind: 'server' });

    const files = tree(join(cwd, 'tv.acme.notes'));
    expect(files).not.toContain('package.json');
    expect(files).not.toContain('tsconfig.json');
    expect(files.filter((f) => f.startsWith('ui/'))).toEqual([]);
    expect(files).toContain('server/src/lib.rs');
  });

  it('leaves out the crate for a page', async () => {
    const cwd = plain();

    await create(cwd, { kind: 'ui' });

    const files = tree(join(cwd, 'tv.acme.notes'));
    expect(files.filter((f) => f.startsWith('server/'))).toEqual([]);
    expect(files).toContain('ui/src/NotesPage.tsx');
  });

  it('names the module in a manifest the schema of the day accepts', async () => {
    const cwd = plain();

    await create(cwd, { name: 'Notes', description: 'Jot things down' });

    expect(json(join(cwd, 'tv.acme.notes'), 'module.json')).toMatchObject({
      id: 'tv.acme.notes',
      name: 'Notes',
      description: 'Jot things down',
      version: '0.1.0',
      feRemote: { module: './remoteEntry.js' },
    });
  });

  it('writes the manifest against schema 3, the one a component is', async () => {
    const cwd = plain();

    await create(cwd);

    expect(json(join(cwd, 'tv.acme.notes'), 'module.json')).toMatchObject({
      $schema: 'https://modules.kroma.tv/schemas/3/manifest.json',
      schemaVersion: 3,
    });
  });

  it('writes a crate whose main is the module, over the one kroma crate', async () => {
    const cwd = plain();

    await create(cwd, { kind: 'server' });

    const at = join(cwd, 'tv.acme.notes');
    const cargo = readFileSync(join(at, 'server', 'Cargo.toml'), 'utf8');
    expect(readFileSync(join(at, 'server', 'src', 'main.rs'), 'utf8')).toBe(
      'kroma::main!(kroma_module_notes::NotesModule);\n',
    );
    expect(cargo).toMatch(/^kroma = \{ path = "[^"]+\/kroma" \}$/m);
    expect(cargo).not.toContain('[profile.');
    expect(readFileSync(join(at, 'rust-toolchain.toml'), 'utf8')).toContain(
      'targets = ["wasm32-wasip2"]',
    );
  });

  it('starts a module that keeps a database from its first migration, already locked', async () => {
    const cwd = plain();

    await create(cwd, { kind: 'server', storage: true });

    const at = join(cwd, 'tv.acme.notes');
    const sql = readFileSync(join(at, 'migrations', '0001_notes.sql'), 'utf8');
    const lock = readFileSync(join(at, 'migrations', 'migrations.lock'), 'utf8');
    const crate = readFileSync(join(at, 'server', 'src', 'lib.rs'), 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS notes');
    expect(lock).toMatch(/^[0-9a-f]{64} {2}0001_notes\.sql\n$/);
    expect(crate).toContain('const SCHEMA: Migrations = kroma::migrations!();');
    expect(crate).toContain('SCHEMA.steps');
  });

  it('depends on the published SDK and extends its tsconfig', async () => {
    const cwd = plain();

    await create(cwd);

    const at = join(cwd, 'tv.acme.notes');
    expect(json(at, 'package.json')).toMatchObject({
      name: 'tv.acme.notes',
      dependencies: { '@kromatv/sdk': expect.any(String) },
      scripts: { dev: 'kroma dev', build: 'kroma build' },
    });
    expect(json(at, 'tsconfig.json')).toMatchObject({ extends: '@kromatv/sdk/tsconfig' });
  });

  it('tells to step into the project and run the CLI its package brings', async () => {
    const cwd = plain();

    await create(cwd);

    const readme = readFileSync(join(cwd, 'tv.acme.notes', 'README.md'), 'utf8');
    expect(printed()).toContain(
      'cd tv.acme.notes\nbunx kroma login http://localhost:4040\nbunx kroma dev',
    );
    expect(readme).toContain('bunx kroma dev   #');
  });

  it('refuses to write over a directory that already holds something', async () => {
    const cwd = plain();
    mkdirSync(join(cwd, 'tv.acme.notes'), { recursive: true });
    writeFileSync(join(cwd, 'tv.acme.notes', 'README.md'), 'mine\n');

    await expect(create(cwd)).rejects.toThrow(/exists and is not empty/);
  });

  it('refuses to answer for itself when it was given no id', async () => {
    const cwd = plain();

    await expect(createCommand({ yes: true, install: false, cwd })).rejects.toThrow(
      /--yes needs an id/,
    );
  });
});

describe('createCommand inside a checkout', () => {
  it('lands under modules/ with workspace links and no toolchain of its own', async () => {
    const cwd = repo();

    await create(cwd);

    const at = join(cwd, 'modules', 'tv.acme.notes');
    const files = tree(at);
    expect(files).not.toContain('rust-toolchain.toml');
    expect(files).not.toContain('.cargo/config.toml');
    expect(files).not.toContain('.gitignore');
    expect(json(at, 'package.json')).toMatchObject({
      name: '@kromatv/module-notes',
      dependencies: { '@kromatv/module-sdk': 'workspace:*', '@kromatv/ui': 'workspace:*' },
    });
    expect(json(at, 'tsconfig.json')).toMatchObject({ extends: '../../tsconfig.base.json' });
  });

  it('tells to run the CLI of the checkout from its root, since npm has no kroma to run', async () => {
    const cwd = repo();
    mkdirSync(join(cwd, 'modules', 'elsewhere'));

    await create(join(cwd, 'modules', 'elsewhere'));

    const readme = readFileSync(join(cwd, 'modules', 'tv.acme.notes', 'README.md'), 'utf8');
    expect(printed()).toContain(
      'cd ../..\nbun run kroma login http://localhost:4040\nbun run kroma dev modules/tv.acme.notes',
    );
    expect(readme).toContain('bun run kroma dev modules/tv.acme.notes');
    expect(printed()).not.toContain('bunx');
    expect(readme).not.toContain('bunx');
  });
});
