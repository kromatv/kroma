import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Catalog, Entry } from '../bundle/catalog';
import { readBundles, toEntries } from '../bundle/read';
import { git } from '../git.fixture';
import { manifestOf, packLibrary, put } from '../module-files.fixture';
import { stampCommand } from './stamp';

let dir: string;

const out = () => join(dir, 'dist', 'modules');
const project = () => join(dir, 'modules', 'tv.acme.notes');
const library = (version: string) => manifestOf({ version, library: true });
const written = () => readFileSync(join(project(), 'module.json'), 'utf8');
const packed = () => readBundles(out()).map((bundle) => bundle.manifest.version);
const stamp = (published: string) => stampCommand({ dirs: [], published, cwd: dir });

function publish(version: string, edit: (entry: Entry) => Partial<Entry> = () => ({})): string {
  packLibrary(project(), library(version), out());
  const modules = toEntries(readBundles(out()), () => '').map((e) => Object.assign(e, edit(e)));
  const catalog: Catalog = { schema: 2, modules };
  const path = join(dir, 'catalog.json');
  put(path, catalog);
  rmSync(out(), { recursive: true });
  return path;
}

const olderBytes = ({ artifacts }: Entry) => ({
  artifacts: artifacts.map((a) => ({ ...a, contentHash: 'older bytes' })),
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-stamp-'));
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('stampCommand', () => {
  it('builds a module whose manifest is behind at its published version, and stamps nothing when its bytes did not move', async () => {
    const catalog = publish('0.3.4');
    put(join(project(), 'module.json'), library('0.3.1'));

    const stamps = await stamp(catalog);

    expect(stamps).toEqual([]);
    expect(packed()).toEqual(['0.3.4']);
  });

  it('gives a module whose bytes moved the next version and builds it again', async () => {
    const catalog = publish('0.3.4', olderBytes);

    const stamps = await stamp(catalog);

    expect(stamps).toMatchObject([
      { id: 'tv.acme.notes', from: '0.3.4', to: '0.3.5', commits: null },
    ]);
    expect(packed()).toEqual(['0.3.5']);
  });

  it('takes the next version from the commits since the tag of the published one', async () => {
    const catalog = publish('0.3.4', olderBytes);
    await git(dir, 'init', '-q');
    await git(dir, 'add', '.');
    await git(dir, 'commit', '-qm', 'feat(notes): first release');
    await git(dir, 'tag', 'tv.acme.notes@0.3.4');
    put(join(project(), 'icon.svg'), '<svg/>');
    await git(dir, 'add', '.');
    await git(dir, 'commit', '-qm', 'feat(notes)!: an icon');

    const stamps = await stamp(catalog);

    expect(stamps).toMatchObject([{ from: '0.3.4', to: '0.4.0', commits: 1 }]);
    expect(console.log).toHaveBeenCalledWith(
      '  tv.acme.notes  0.3.4 -> 0.4.0  (1 commit(s) since tv.acme.notes@0.3.4)',
    );
  });

  it('keeps a later version written in module.json by hand', async () => {
    const catalog = publish('0.3.4', olderBytes);
    put(join(project(), 'module.json'), library('1.0.0'));

    const stamps = await stamp(catalog);

    expect(stamps).toEqual([]);
    expect(packed()).toEqual(['1.0.0']);
  });

  it('puts every manifest back as it was written, even when a build fails', async () => {
    const catalog = publish('0.3.4', () => ({ version: '0.3.9' }));
    put(join(project(), 'module.json'), manifestOf({ version: '0.3.4' }));
    put(join(project(), 'server/Cargo.toml'), '[package]\nname = "notes"\n');
    const before = written();

    await expect(stamp(catalog)).rejects.toThrow('tv.acme.notes');

    expect(written()).toBe(before);
  });

  it('starts from what its own repository publishes when no catalog is named', async () => {
    const catalog = readFileSync(publish('0.3.4', olderBytes), 'utf8');
    const read: string[] = [];
    vi.stubEnv('GITHUB_REPOSITORY', 'acme/modules');
    vi.stubEnv('GH_TOKEN', 't0k');
    vi.stubGlobal('fetch', async (url: string) => {
      read.push(url);
      const found = url.endsWith('/contents/catalog.json?ref=kroma-registry');
      return found ? new Response(catalog) : new Response('', { status: 404 });
    });

    const stamps = await stampCommand({ dirs: [], cwd: dir });

    expect(stamps).toMatchObject([{ from: '0.3.4', to: '0.3.5' }]);
    expect(read).toContain(
      'https://api.github.com/repos/acme/modules/contents/catalog.json?ref=kroma-registry',
    );
  });

  it('starts a KROMA checkout from the official catalog', async () => {
    const catalog = readFileSync(publish('0.3.4', olderBytes), 'utf8');
    const fetched = vi.fn(async (_url: string) => new Response(catalog));
    put(join(dir, 'server', 'Cargo.toml'), '[package]\n');
    vi.stubGlobal('fetch', fetched);

    await stampCommand({ dirs: [], cwd: dir });

    expect(fetched.mock.calls.map(([url]) => url)).toEqual([
      'https://modules.kroma.tv/modules.json',
    ]);
  });
});
