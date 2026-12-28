import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { put } from '../module-files.fixture';
import { type CreateOptions, createCommand } from './create';

function plain(): string {
  return mkdtempSync(join(tmpdir(), 'kroma-create-'));
}

function repo(): string {
  const dir = plain();
  mkdirSync(join(dir, 'modules'));
  put(join(dir, 'server', 'Cargo.toml'), '[package]\nname = "kroma-server"\nversion = "1.2.3"\n');
  put(join(dir, 'rust-toolchain.toml'), '[toolchain]\nchannel = "1.99.0"\n');
  put(join(dir, 'package.json'), { name: 'kroma' });
  return dir;
}

function create(cwd: string, over: CreateOptions = {}): Promise<number> {
  return createCommand({ id: 'tv.acme.notes', yes: true, install: false, cwd, ...over });
}

function tree(at: string): string[] {
  return readdirSync(at, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name).slice(at.length + 1))
    .filter((path) => !path.split('/').includes('.git'))
    .sort();
}

function json(at: string, rel: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(at, rel), 'utf8'));
}

const printed = () => vi.mocked(console.log).mock.calls.flat().join('\n');

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('createCommand outside a checkout', () => {
  it('writes a page, a component and everything that packs them', async () => {
    const cwd = plain();

    await create(cwd);

    expect(tree(join(cwd, 'tv.acme.notes'))).toEqual([
      '.cargo/config.toml',
      '.github/workflows/check.yml',
      '.github/workflows/publish.yml',
      '.gitignore',
      '.vscode/settings.json',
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
      'server/src/tests.rs',
      'tsconfig.json',
      'ui/src/api.gen.ts',
      'ui/src/module.tsx',
      'ui/src/notes-page.test.tsx',
      'ui/src/notes-page.tsx',
    ]);
  });

  it('leaves out the page for a component alone, and keeps the package its crates come from', async () => {
    const cwd = plain();

    await create(cwd, { kind: 'server' });

    const at = join(cwd, 'tv.acme.notes');
    const files = tree(at);
    expect(files).not.toContain('tsconfig.json');
    expect(files.filter((f) => f.startsWith('ui/') || f.startsWith('locales/'))).toEqual([]);
    expect(files).toContain('server/src/lib.rs');
    expect(json(at, 'package.json').dependencies).toEqual({ '@kromatv/sdk': expect.any(String) });
  });

  it('leaves out the crate for a page', async () => {
    const cwd = plain();

    await create(cwd, { kind: 'ui' });

    const files = tree(join(cwd, 'tv.acme.notes'));
    expect(files.filter((f) => f.startsWith('server/'))).toEqual([]);
    expect(files).toContain('ui/src/notes-page.tsx');
    expect(files).not.toContain('ui/src/api.gen.ts');
    expect(files).not.toContain('.vscode/settings.json');
    expect(printed()).not.toContain('kroma test');
  });

  it('names the module in a manifest the schema of the day accepts', async () => {
    const cwd = plain();

    await create(cwd, { name: 'Notes', description: 'Jot things down' });

    expect(json(join(cwd, 'tv.acme.notes'), 'module.json')).toMatchObject({
      $schema: 'https://modules.kroma.tv/schemas/3/manifest.json',
      schemaVersion: 3,
      id: 'tv.acme.notes',
      name: 'Notes',
      description: 'Jot things down',
      version: '0.1.0',
      feRemote: { module: './remoteEntry.js' },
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
    expect(crate).toContain('fn schema(&self) -> Migrations');
    expect(crate).toContain('routes![notes::list, notes::add, notes::remove]');
  });

  it('depends on the published SDK and extends its tsconfig', async () => {
    const cwd = plain();

    await create(cwd);

    const at = join(cwd, 'tv.acme.notes');
    expect(json(at, 'package.json')).toMatchObject({
      name: 'tv.acme.notes',
      dependencies: { '@kromatv/sdk': expect.any(String) },
      scripts: { dev: 'kroma dev', test: 'kroma test', build: 'kroma build' },
    });
    expect(readFileSync(join(at, 'tsconfig.json'), 'utf8')).toBe(
      '{\n  "extends": "@kromatv/sdk/tsconfig",\n  "include": ["ui/src"]\n}\n',
    );
  });

  it('names the page after its slug and imports it by that name', async () => {
    const cwd = plain();

    await create(cwd, { id: 'tv.acme.my-notes', kind: 'ui' });

    const src = join(cwd, 'tv.acme.my-notes', 'ui', 'src');
    expect(tree(src)).toEqual(['module.tsx', 'my-notes-page.test.tsx', 'my-notes-page.tsx']);
    expect(readFileSync(join(src, 'module.tsx'), 'utf8')).toContain("import('./my-notes-page')");
    expect(readFileSync(join(src, 'my-notes-page.test.tsx'), 'utf8')).toContain(
      "import MyNotesPage from './my-notes-page';",
    );
  });

  it('tells to step into the project and run the CLI its package brings', async () => {
    const cwd = plain();

    await create(cwd);

    const readme = readFileSync(join(cwd, 'tv.acme.notes', 'README.md'), 'utf8');
    expect(printed()).toMatch(
      /cd tv\.acme\.notes\nbunx kroma dev .*\nbunx kroma icon .*\nbunx kroma test /,
    );
    expect(readme).toContain('bunx kroma dev     #');
  });

  it('leaves no placeholder of its templates behind, whatever the kind', async () => {
    const cwd = plain();
    const shapes: CreateOptions[] = [
      { id: 'tv.acme.a' },
      { id: 'tv.acme.b', storage: true },
      { id: 'tv.acme.c', kind: 'server' },
      { id: 'tv.acme.d', kind: 'ui' },
    ];

    await Promise.all(shapes.map((shape) => create(cwd, shape)));

    const left = tree(cwd).filter((f) => /__[A-Z]/.test(readFileSync(join(cwd, f), 'utf8') + f));
    expect(left).toEqual([]);
  });

  it('starts a git history, unless the folder is already in one', async () => {
    const cwd = plain();

    await create(cwd, { id: 'tv.acme.first' });
    await create(join(cwd, 'tv.acme.first'), { id: 'tv.acme.second' });

    expect(existsSync(join(cwd, 'tv.acme.first', '.git', 'HEAD'))).toBe(true);
    expect(existsSync(join(cwd, 'tv.acme.first', 'tv.acme.second', '.git'))).toBe(false);
  });

  it('writes into the folder it runs in when that is the one asked for', async () => {
    const cwd = plain();

    await create(cwd, { dir: '.', kind: 'ui' });

    expect(tree(cwd)).toContain('module.json');
    expect(printed()).toContain('created tv.acme.notes in . (');
  });

  it('refuses to write over a directory that already holds something', async () => {
    const cwd = plain();
    put(join(cwd, 'tv.acme.notes', 'README.md'), 'mine\n');

    await expect(create(cwd)).rejects.toThrow(/exists and is not empty/);
  });

  it('refuses to answer for itself when it was given no id', async () => {
    const cwd = plain();

    await expect(createCommand({ yes: true, install: false, cwd })).rejects.toThrow(
      /--yes needs an id/,
    );
  });
});

describe('createCommand from an example', () => {
  it('copies the example as the author’s own module, on the SDK this CLI came in', async () => {
    const cwd = plain();

    await create(cwd, { id: 'tv.acme.evening', example: 'tonight' });

    const at = join(cwd, 'tv.acme.evening');
    const named = tree(at).filter((f) =>
      readFileSync(join(at, f), 'utf8').includes('tv.acme.tonight'),
    );
    expect(json(at, 'module.json')).toMatchObject({ id: 'tv.acme.evening', name: 'Tonight' });
    expect(json(at, 'package.json')).toMatchObject({
      name: 'tv.acme.evening',
      dependencies: { '@kromatv/sdk': '*' },
    });
    expect(named).toEqual([]);
    expect(tree(at)).toEqual(
      expect.arrayContaining([
        '.gitignore',
        'README.md',
        'server/src/evening.rs',
        '.vscode/settings.json',
      ]),
    );
  });

  it('keeps the example’s own id for whoever only wants to run it', async () => {
    const cwd = plain();

    await create(cwd, { id: undefined, example: 'tonight' });

    expect(json(join(cwd, 'tv.acme.tonight'), 'module.json').id).toBe('tv.acme.tonight');
  });

  it('lists the examples there are when the name is none of them', async () => {
    const cwd = plain();

    await expect(create(cwd, { example: 'todo' })).rejects.toThrow(
      'no example is called "todo"; there is bedtime, diary, dim, next, tonight, week',
    );
  });

  it('refuses inside a checkout, where a module is linked to the workspace', async () => {
    const cwd = repo();

    await expect(create(cwd, { example: 'tonight' })).rejects.toThrow('outside the KROMA checkout');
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
    expect(files.filter((f) => f.startsWith('.github/') || f.startsWith('.vscode/'))).toEqual([]);
    expect(json(at, 'package.json')).toMatchObject({
      name: '@kromatv/module-notes',
      dependencies: { '@kromatv/module-sdk': 'workspace:*', '@kromatv/ui': 'workspace:*' },
    });
    expect(json(at, 'tsconfig.json')).toMatchObject({ extends: '../../tsconfig.base.json' });
  });

  it('needs no package for a component alone, whose crates are in the workspace', async () => {
    const cwd = repo();

    await create(cwd, { kind: 'server', install: true });

    expect(tree(join(cwd, 'modules', 'tv.acme.notes'))).not.toContain('package.json');
  });

  it('tells to run the CLI of the checkout from its root, since npm has no kroma to run', async () => {
    const cwd = repo();
    mkdirSync(join(cwd, 'modules', 'elsewhere'));

    await create(join(cwd, 'modules', 'elsewhere'));

    const readme = readFileSync(join(cwd, 'modules', 'tv.acme.notes', 'README.md'), 'utf8');
    expect(printed()).toMatch(
      /cd \.\.\/\.\.\nbun run kroma dev modules\/tv\.acme\.notes .*\nbun run kroma icon .*\nbun run kroma test modules/,
    );
    expect(readme).toContain('bun run kroma dev modules/tv.acme.notes');
    expect(printed()).not.toContain('bunx');
    expect(readme).not.toContain('bunx');
  });
});
