import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { git } from '../git.fixture';
import { put } from '../module-files.fixture';
import { byCodeUnit } from '../sort';
import { type CreateOptions, createCommand } from './create';
import { initCommand } from './init';

let cwd: string;

const root = () => join(cwd, 'Acme Modules');
const init = () => initCommand({ dir: 'Acme Modules', install: false, cwd });
const read = (...path: string[]) => readFileSync(join(root(), ...path), 'utf8');
const json = (...path: string[]) => JSON.parse(read(...path));
const printed = () => vi.mocked(console.log).mock.calls.flat().join('\n');

function create(over: CreateOptions = {}): Promise<number> {
  return createCommand({ id: 'tv.acme.notes', yes: true, install: false, cwd: root(), ...over });
}

function tree(at: string): string[] {
  return readdirSync(at, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name).slice(at.length + 1))
    .filter((path) => !path.startsWith('.git/'))
    .sort(byCodeUnit);
}

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'kroma-init-'));
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('initCommand', () => {
  it('writes what the modules of one repository share, and starts its history', async () => {
    const code = await init();

    expect(code).toBe(0);
    expect(tree(root())).toEqual([
      '.cargo/config.toml',
      '.github/workflows/check.yml',
      '.github/workflows/publish.yml',
      '.gitignore',
      'README.md',
      'package.json',
      'rust-toolchain.toml',
    ]);
    expect(json('package.json')).toMatchObject({
      name: 'acme-modules',
      private: true,
      workspaces: ['modules/*'],
      dependencies: { '@kromatv/sdk': expect.any(String) },
    });
    expect(existsSync(join(root(), '.git', 'HEAD'))).toBe(true);
    expect(printed()).toContain('cd Acme Modules\nbun run kroma create');
  });

  it('names it for what it holds when its folder has no letter to name it by', async () => {
    await initCommand({ dir: '___', install: false, cwd });

    const { name } = JSON.parse(readFileSync(join(cwd, '___', 'package.json'), 'utf8'));
    expect(name).toBe('kroma-modules');
  });

  it('leaves no placeholder of its templates behind', async () => {
    await init();

    expect(tree(root()).filter((file) => /__[A-Z]/.test(read(file)))).toEqual([]);
  });

  it('versions a module from its commits when it publishes, so a merge needs no number', async () => {
    await init();

    const publish = read('.github', 'workflows', 'publish.yml');
    expect(publish).toContain('fetch-depth: 0');
    expect(publish).toContain('bun run kroma stamp');
    expect(publish).not.toContain('kroma build');
  });

  it('starts in a repository just cloned, which holds a git history alone', async () => {
    await git(cwd, 'init', '-q');

    const code = await initCommand({ install: false, cwd });

    expect(code).toBe(0);
    expect(tree(cwd)).toContain('package.json');
    expect(printed()).not.toContain('cd ');
  });

  it('refuses a folder that already holds something', async () => {
    put(join(root(), 'README.md'), 'mine\n');

    await expect(init()).rejects.toThrow(/exists and is not empty/);
  });
});

describe('createCommand in a repository of modules', () => {
  it('adds each module under modules/, on the SDK and the toolchain they share', async () => {
    await init();

    await create();
    await create({ id: 'tv.acme.clock', kind: 'server' });

    expect(readdirSync(join(root(), 'modules')).sort(byCodeUnit)).toEqual([
      'tv.acme.clock',
      'tv.acme.notes',
    ]);
    expect(tree(join(root(), 'modules', 'tv.acme.clock'))).toEqual([
      'README.md',
      'icon.svg',
      'module.json',
      'server/Cargo.toml',
      'server/src/lib.rs',
      'server/src/main.rs',
      'server/src/tests.rs',
    ]);
    expect(json('modules', 'tv.acme.notes', 'package.json')).toEqual({
      name: 'tv.acme.notes',
      version: '0.0.0',
      private: true,
      type: 'module',
      description: '',
      dependencies: { zod: expect.any(String) },
    });
    expect(json('modules', 'tv.acme.notes', 'tsconfig.json').extends).toBe('@kromatv/sdk/tsconfig');
    expect(read('modules', 'tv.acme.notes', 'server', 'Cargo.toml')).toContain(
      'path = "../../../node_modules/@kromatv/sdk/rust/kroma"',
    );
  });

  it('tells to run the CLI of the repository from its root', async () => {
    await init();

    await create();

    const readme = read('modules', 'tv.acme.notes', 'README.md');
    expect(printed()).toContain('\nbun run kroma dev modules/tv.acme.notes ');
    expect(readme).toContain('bun run kroma dev modules/tv.acme.notes ');
    expect(readme).toContain('bun run kroma test modules/tv.acme.notes ');
  });

  it('puts an example on the SDK of the repository', async () => {
    await init();

    await create({ id: 'tv.acme.evening', example: 'tonight' });

    const { dependencies } = json('modules', 'tv.acme.evening', 'package.json');
    const cargo = read('modules', 'tv.acme.evening', 'server', 'Cargo.toml');
    expect(Object.keys(dependencies)).toEqual(['zod']);
    expect(cargo).toContain('"../../../node_modules/@kromatv/sdk/rust/kroma"');
    expect(cargo).not.toContain('"../node_modules');
    expect(tree(join(root(), 'modules', 'tv.acme.evening'))).not.toContain('rust-toolchain.toml');
  });

  it('refuses a folder outside modules/, where the repository would not see it', async () => {
    await init();

    await expect(create({ dir: 'extras/notes' })).rejects.toThrow('leave the folder out');
    expect(existsSync(join(root(), 'extras'))).toBe(false);
  });
});
