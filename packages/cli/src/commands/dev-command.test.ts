import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { put } from '../module-files.fixture';
import { uploadBundle } from '../server';
import { devCommand } from './dev';

const watchers = vi.hoisted(() => new Map<string, (event: string, name: string) => void>());
const live = vi.hoisted((): { hot: unknown; web: string | null; pages: string[] } => ({
  hot: null,
  web: 'http://nas.local:4040',
  pages: [],
}));

vi.mock('node:fs', async (actual) => ({
  ...(await actual<typeof import('node:fs')>()),
  watch: (path: string, _options: unknown, listener: (event: string, name: string) => void) => {
    watchers.set(path, listener);
    return { close: () => undefined };
  },
}));
vi.mock('../server', async (actual) => ({
  ...(await actual<typeof import('../server')>()),
  uploadBundle: vi.fn(() => Promise.resolve()),
}));
vi.mock('../throwaway/server-for-dev', () => ({
  serverForDev: () =>
    Promise.resolve({
      url: 'http://nas.local:4040',
      token: 'session',
      throwaway: false,
      web: live.web,
    }),
}));
vi.mock('../cargo', async (actual) => ({
  ...(await actual<typeof import('../cargo')>()),
  buildComponent: () => Promise.resolve('/target/module.wasm'),
}));
vi.mock('../fe/build', () => ({ buildFrontend: () => Promise.resolve(true) }));
vi.mock('../fe/pages', () => ({ builtPages: () => Promise.resolve(live.pages) }));
vi.mock('../bundle/pack', () => ({
  packForDev: () => ({ path: '/dist/dev/tv.kroma.notes.kmod', file: 'tv.kroma.notes.kmod' }),
}));
vi.mock('./i18n', () => ({ writeMessageTypes: () => undefined }));
vi.mock('../until-signal', () => ({ untilSignal: () => Promise.resolve() }));
vi.mock('./dev-hot', () => ({ HotUi: { start: () => Promise.resolve(live.hot) } }));

const MANIFEST = { schemaVersion: 3, id: 'tv.kroma.notes', name: 'Notes', version: '1.2.0' };

let dir = '';

const fakeHot = () => ({
  takes: vi.fn(() => true),
  keep: vi.fn(() => Promise.resolve()),
  stop: vi.fn(() => Promise.resolve(false)),
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-dev-command-'));
  put(join(dir, 'module.json'), MANIFEST);
  watchers.clear();
  live.hot = null;
  live.web = 'http://nas.local:4040';
  live.pages = [];
  vi.mocked(uploadBundle).mockClear();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('devCommand', () => {
  it('installs the module once, keeps the live UI, and stops it on the way out', async () => {
    const hot = fakeHot();
    live.hot = hot;

    const code = await devCommand({ cwd: dir });

    expect(code).toBe(0);
    expect(uploadBundle).toHaveBeenCalledTimes(1);
    expect(hot.keep).toHaveBeenCalled();
    expect(hot.stop).toHaveBeenCalled();
  });

  it('leaves a save the live UI takes to the page', async () => {
    const hot = fakeHot();
    live.hot = hot;
    await devCommand({ cwd: dir });

    watchers.get(join(dir, 'module.json'))?.('change', '');
    await new Promise((settle) => setTimeout(settle, 200));

    expect(hot.takes).toHaveBeenCalledWith(join(dir, 'module.json'));
    expect(uploadBundle).toHaveBeenCalledTimes(1);
  });

  it('reinstalls on a save when nothing serves the UI live', async () => {
    await devCommand({ cwd: dir });

    watchers.get(join(dir, 'module.json'))?.('change', '');

    await vi.waitFor(() => expect(uploadBundle).toHaveBeenCalledTimes(2));
  });

  it('says where each page of the module opens, once', async () => {
    live.pages = ['/notes', '/admin/notes/setup'];
    await devCommand({ cwd: dir });

    watchers.get(join(dir, 'module.json'))?.('change', '');
    await vi.waitFor(() => expect(uploadBundle).toHaveBeenCalledTimes(2));

    const said = vi.mocked(console.log).mock.calls.flat().join('\n');
    expect(said.match(/http:\/\/nas\.local:4040\/\S+/g)).toEqual([
      'http://nas.local:4040/notes',
      'http://nas.local:4040/admin/notes/setup',
    ]);
  });

  it('opens the one page a module has, not the admin', async () => {
    live.pages = ['/notes'];

    await devCommand({ cwd: dir });

    const said = vi.mocked(console.log).mock.calls.flat().join('\n');
    expect(said).toContain('http://nas.local:4040/notes');
    expect(said).not.toContain('/admin/');
  });

  it('points at the module in the admin when it has no page of its own', async () => {
    await devCommand({ cwd: dir });

    const said = vi.mocked(console.log).mock.calls.flat().join('\n');
    expect(said).toContain('http://nas.local:4040/admin/modules/tv.kroma.notes');
  });

  it('names no address for a server without a web client', async () => {
    live.web = null;

    await devCommand({ cwd: dir });

    expect(vi.mocked(console.log).mock.calls.flat().join('\n')).not.toContain('/admin/');
  });
});
