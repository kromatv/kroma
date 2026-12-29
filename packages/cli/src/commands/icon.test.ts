import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readIcon } from '@kromatv/icon-studio';
import { beforeEach, expect, it, vi } from 'vitest';
import { readIconFile } from '../icon/icon-file';
import { iconRequest } from '../icon/icon-request';
import { openStudio } from '../icon/open-studio';
import { manifestOf, put } from '../module-files.fixture';
import { openBrowser } from '../open-browser';
import { type IconOptions, iconCommand } from './icon';

const close = vi.hoisted(() => vi.fn());

vi.mock('../icon/open-studio', () => ({
  openStudio: vi.fn(() => ({ url: 'http://localhost:4141', close })),
}));
vi.mock('../icon/studio-files', () => ({
  studioFiles: () => ({
    tabler: async () =>
      JSON.stringify({
        outline: Object.fromEntries(
          Array.from({ length: 41 }, (_, at) => [`bell-${at}`, `M${at} 0`]),
        ),
        filled: {},
        words: {},
      }),
  }),
}));
vi.mock('../open-browser', () => ({ openBrowser: vi.fn() }));
vi.mock('../until-signal', () => ({ untilSignal: () => Promise.resolve() }));

let dir = '';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-icon-command-'));
  put(join(dir, 'module.json'), manifestOf());
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

const said = () => vi.mocked(console.log).mock.calls.flat().join('\n');

const icon = (typed: Record<string, string>, over: Partial<IconOptions> = {}) =>
  iconCommand({ cwd: dir, request: iconRequest(typed), open: true, ...over });

it('opens the studio in the browser until it is stopped', async () => {
  const code = await icon({});

  expect(code).toBe(0);
  expect(openStudio).toHaveBeenCalledWith(expect.objectContaining({ id: 'tv.acme.notes' }), null);
  expect(openBrowser).toHaveBeenCalledWith('http://localhost:4141');
  expect(close).toHaveBeenCalled();
  expect(said()).toContain('http://localhost:4141');
});

it('only says where the studio is when asked not to open it', async () => {
  await iconCommand({ cwd: tmpdir(), dir, request: iconRequest({}), open: false });

  expect(openBrowser).not.toHaveBeenCalled();
});

it('opens on an icon to download in a folder with no module', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'kroma-no-module-'));

  const code = await icon({}, { cwd });

  expect(code).toBe(0);
  expect(openStudio).toHaveBeenCalledWith(expect.objectContaining({ id: null }), null);
  expect(openBrowser).toHaveBeenCalledWith('http://localhost:4141');
  expect(close).toHaveBeenCalled();
  expect(said()).toContain('download the icon');
  expect(readdirSync(cwd)).toEqual([]);
});

it('asks for a module where there is something only a module can take', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'kroma-modules-'));
  const drawing = icon({ ground: 'crimson' }, { cwd });
  await expect(drawing).rejects.toThrow('no module.json there');

  put(join(cwd, 'modules', 'tv.acme.notes', 'module.json'), manifestOf());

  await expect(icon({}, { cwd })).rejects.toThrow('no module.json there');
  await expect(icon({}, { cwd, dir: 'art' })).rejects.toThrow('no module.json there');
  expect(openStudio).not.toHaveBeenCalled();
});

it('draws what the options ask for, over the icon there is', async () => {
  put(join(dir, 'art', 'logo.svg'), '<svg><path d="M7 7"/></svg>');

  const code = await icon({ ground: 'crimson' });
  await icon({ icon: 'bell-7' });
  const first = readIcon(readIconFile(dir) ?? '');
  await icon({ drawing: 'art/logo.svg' });
  const second = readIcon(readIconFile(dir) ?? '');

  expect(code).toBe(0);
  expect(first).toMatchObject({ ground: { ink: '#DC2626' }, glyph: { name: 'tabler:bell-7' } });
  expect(second).toMatchObject({ ground: { ink: '#DC2626' }, glyph: { name: 'art/logo.svg' } });
  expect(readIconFile(dir)).toContain('<title>Notes</title>');
  expect(openStudio).not.toHaveBeenCalled();
  expect(said()).toContain('icon.svg');
});

it('lists the names words find, Tabler first, and says how many it left out', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ icons: ['tabler:bell-1', 'mdi:bell'] }));

  const code = await icon({}, { search: 'bell' });

  expect(code).toBe(0);
  expect(said()).toContain('tabler:bell-0\ntabler:bell-1\n');
  expect(said()).toContain('and 2 more');
  expect(readIconFile(dir)).toBeNull();
});

it('names each icon once, and leaves none out of the most it lists', async () => {
  const others = Array.from({ length: 29 }, (_, at) => `mdi:bell-${at}`);
  vi.stubGlobal('fetch', async () => Response.json({ icons: ['tabler:bell-1', ...others] }));

  await icon({}, { search: 'bell-1' });

  const lines = said().split('\n');
  expect(lines).toHaveLength(40);
  expect(lines.slice(-30)).toEqual(['tabler:bell-19', ...others]);
});

it('lists only the Tabler icons offline, and fails when there is none', async () => {
  vi.stubGlobal('fetch', async () => Promise.reject(new Error('offline')));

  const found = await icon({}, { search: 'bell-40' });
  const none = await icon({}, { search: 'zebra' });

  expect(said()).toBe('tabler:bell-40');
  expect([found, none]).toEqual([0, 1]);
});
