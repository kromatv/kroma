import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../cargo', async (importActual) => ({
  ...(await importActual<typeof import('../cargo')>()),
  cargo: vi.fn(),
}));

import { manifestOf, put } from '../module-files.fixture';
import { fakeCargo } from '../api/fake-cargo.fixture';
import { cargo } from '../cargo';
import { checkCommand } from './check';

let dir = '';

function moduleAt(name: string, id: string, entry?: string): void {
  const at = join(dir, 'modules', name);
  put(join(at, 'module.json'), manifestOf({ id, name: id }));
  if (entry === undefined) {
    return;
  }
  put(join(at, 'ui', 'src', 'module.tsx'), entry);
}

const SETTINGS = 'tv.acme.torrents/client.settings';

function fillerAt(name: string, id: string): string {
  const at = join(dir, 'modules', name);
  const ui = { [SETTINGS]: [{ id: 'advanced' }] };
  const engines = { server: '>=0.1.40' };
  put(join(at, 'module.json'), manifestOf({ id, name: id, engines, ui }));
  return at;
}

function crateAt(name: string, cargoToml: string): void {
  put(join(dir, 'modules', name, 'server', 'Cargo.toml'), cargoToml);
}

function modules(): string {
  dir = mkdtempSync(join(tmpdir(), 'kroma-check-'));
  return dir;
}

function said(): string {
  const lines = vi.mocked(console.error).mock.calls.flat();
  return lines.join('\n');
}

beforeEach(() => {
  vi.mocked(cargo).mockReset();
  vi.stubEnv('KMOD_TARGET_DIR', '');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  if (dir) {
    rmSync(dir, { recursive: true, force: true });
  }
  dir = '';
});

describe('checkCommand', () => {
  it('passes a set of modules whose manifests are valid and distinct', async () => {
    modules();
    moduleAt('notes', 'tv.acme.notes');
    moduleAt('lists', 'tv.acme.lists');

    const code = await checkCommand({ dirs: [], rust: false, ts: false, cwd: dir });

    expect(code).toBe(0);
  });

  it('refuses a slot of another module the module holds no contract for', async () => {
    modules();
    fillerAt('qbit', 'tv.acme.qbit');

    const code = await checkCommand({ dirs: [], rust: false, ts: false, cwd: dir });

    expect(code).toBe(1);
    expect(said()).toContain(
      `tv.acme.qbit: ui: "${SETTINGS}": no points/tv.acme.torrents.json, the contract that opens it; run \`kroma point add tv.acme.torrents\``,
    );
  });

  it('accepts a slot of another module that its pinned contract opens as a panel', async () => {
    modules();
    const at = fillerAt('qbit', 'tv.acme.qbit');
    mkdirSync(join(at, 'points'));
    const slot = { kind: 'panel', version: 1, revision: 1, props: 'Settings' };
    const contract = {
      definer: 'tv.acme.torrents',
      points: {},
      slots: { 'client.settings': slot },
      types: { Settings: { fields: { clientId: 'string' } } },
    };
    put(join(at, 'points', 'tv.acme.torrents.json'), contract);

    const code = await checkCommand({ dirs: [], rust: false, ts: false, cwd: dir });

    expect(code).toBe(0);
  });

  it('refuses a module that needs a server past the one this tree prepares', async () => {
    modules();
    put(join(dir, 'server', 'Cargo.toml'), '[package]\nversion = "0.1.39"\n');
    moduleAt('notes', 'tv.acme.notes');
    put(
      join(dir, 'modules', 'notes', 'module.json'),
      manifestOf({ engines: { server: '>=0.1.40' } }),
    );

    const code = await checkCommand({ dirs: [], rust: false, ts: false, cwd: dir });

    expect(code).toBe(1);
    expect(said()).toContain('tv.acme.notes: needs server 0.1.40, past 0.1.39');
  });

  it('refuses a module whose core grant names a table the core schema does not have', async () => {
    modules();
    moduleAt('notes', 'tv.acme.notes');
    put(
      join(dir, 'modules', 'notes', 'module.json'),
      manifestOf({ storage: { core: { read: ['downloads', 'notes_archive.body'] } } }),
    );

    const code = await checkCommand({ dirs: [], rust: false, ts: false, cwd: dir });

    expect(code).toBe(1);
    expect(said()).toContain('tv.acme.notes: storage.core names "notes_archive"');
  });

  it('names both directories when two modules claim the same id', async () => {
    modules();
    moduleAt('notes', 'tv.acme.notes');
    moduleAt('notes-fork', 'tv.acme.notes');

    const code = await checkCommand({ dirs: [], rust: false, ts: false, cwd: dir });

    expect(code).toBe(1);
    expect(said()).toContain('duplicate module id "tv.acme.notes"');
    expect(said()).toContain('notes-fork');
  });

  it('reads the catalogs beside a module that declares notification types', async () => {
    modules();
    moduleAt('notes', 'tv.acme.notes');
    const at = join(dir, 'modules', 'notes');
    put(
      join(at, 'module.json'),
      manifestOf({
        notifications: [
          { type: 'tv.acme.notes/note.shared', category: 'media', titleKey: 't', bodyKey: 'b' },
        ],
      }),
    );
    put(join(at, 'locales', 'en.json'), { t: 'Shared' });

    const code = await checkCommand({ dirs: [], rust: false, ts: false, cwd: dir });

    expect(code).toBe(1);
    expect(said()).toContain('names "b", which locales/en.json lacks');
  });

  it('reads them from a folder per language too, every file of it', async () => {
    modules();
    moduleAt('notes', 'tv.acme.notes');
    const at = join(dir, 'modules', 'notes');
    const shared = { type: 'tv.acme.notes/note.shared', category: 'media' } as const;
    const notifications = [{ ...shared, titleKey: 'note.title', bodyKey: 'share.body' }];
    put(join(at, 'module.json'), manifestOf({ notifications }));
    put(join(at, 'locales', 'fr', 'note.json'), { 'note.title': 'T' });
    put(join(at, 'locales', 'fr', 'share', 'text.json'), { 'share.body': 'B' });
    put(join(at, 'locales', 'en', 'note.json'), { 'note.title': 'T' });

    const code = await checkCommand({ dirs: [], rust: false, ts: false, cwd: dir });

    expect(code).toBe(1);
    expect(said()).toContain('names "share.body", which locales/en/ lacks');
    expect(said()).not.toContain('locales/fr/');
  });

  it('lints the crate here and its component for wasm32-wasip2, with the features the build enables', async () => {
    modules();
    moduleAt('notes', 'tv.acme.notes');
    crateAt(
      'notes',
      '[package]\nname = "kroma-notes"\n\n[package.metadata.kmod]\nfeatures = ["local"]\n\n[[bin]]\nname = "module"\n',
    );
    vi.mocked(cargo).mockResolvedValue(0);

    const code = await checkCommand({ dirs: [], ts: false, cwd: dir });

    expect(code).toBe(0);
    expect(vi.mocked(cargo).mock.calls.map(([, args]) => args)).toEqual([
      ['clippy', '--all-targets', '--', '-D', 'warnings'],
      [
        'clippy',
        '--bin',
        'module',
        '--features',
        'local',
        '--target',
        'wasm32-wasip2',
        '--',
        '-D',
        'warnings',
      ],
    ]);
  });

  it('names the module whose component does not build for wasm32-wasip2', async () => {
    modules();
    moduleAt('notes', 'tv.acme.notes');
    crateAt('notes', '[package]\nname = "kroma-notes"\n\n[[bin]]\nname = "module"\n');
    vi.mocked(cargo).mockImplementation(async (_cwd, args) =>
      args.includes('--target') ? 101 : 0,
    );

    const code = await checkCommand({ dirs: [], ts: false, cwd: dir });

    expect(code).toBe(1);
    expect(said()).toContain('tv.acme.notes: clippy failed for wasm32-wasip2');
    expect(said()).toContain('1 problem(s)');
  });

  it('names the module whose routes cannot be read for its generated client', async () => {
    modules();
    moduleAt('notes', 'tv.acme.notes', 'export default {};\n');
    crateAt(
      'notes',
      '[package]\nname = "kroma-notes"\n\n[dependencies]\nkroma = "0.1"\n\n[[bin]]\nname = "module"\n',
    );
    vi.mocked(cargo).mockResolvedValue(0);
    fakeCargo(dir, { stderr: 'error: could not compile `kroma-notes`\n', exitCode: 101 });

    const code = await checkCommand({ dirs: [], ts: false, cwd: dir });

    expect(code).toBe(1);
    expect(said()).toContain('tv.acme.notes: could not read its routes');
  });

  it('lints a library crate here only, since it builds no component', async () => {
    modules();
    moduleAt('scene', 'tv.acme.scene');
    crateAt('scene', '[package]\nname = "kroma-scene"\n');
    vi.mocked(cargo).mockResolvedValue(0);

    await checkCommand({ dirs: [], ts: false, cwd: dir });

    expect(vi.mocked(cargo).mock.calls.map(([, args]) => args)).toEqual([
      ['clippy', '--all-targets', '--', '-D', 'warnings'],
    ]);
  });

  it('refuses a migration the lock does not name, and locks it under --fix', async () => {
    modules();
    moduleAt('notes', 'tv.acme.notes');
    put(join(dir, 'modules', 'notes', 'migrations', '0001_notes.sql'), 'SELECT 1;\n');

    const codes = [
      await checkCommand({ dirs: [], rust: false, ts: false, cwd: dir }),
      await checkCommand({ dirs: [], rust: false, ts: false, fix: true, cwd: dir }),
    ];

    expect(codes).toEqual([1, 0]);
    expect(said()).toContain('migrations/0001_notes.sql is not locked yet');
  });

  it('reports a frontend with no tsconfig beside it, and its imports all the same', async () => {
    modules();
    moduleAt('notes', 'tv.acme.notes', "import { Button } from '#ui/atoms/button';\n");

    const code = await checkCommand({ dirs: [], rust: false, cwd: dir });

    expect(code).toBe(1);
    expect(said()).toContain('no tsconfig.json beside the frontend');
    expect(said()).toContain("is the kit's private alias");
  });
});
