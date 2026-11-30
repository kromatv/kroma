import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '../project';
import { finishDev, partOf, watchProject } from './dev';

const project: Project = {
  dir: '/modules/tv.acme.notes',
  manifest: { id: 'tv.acme.notes', name: 'Notes', version: '0.1.0' },
  server: null,
  ui: null,
};

const part = (rel: string) => partOf(project, join(project.dir, rel));

describe('partOf', () => {
  it('rebuilds the component for a source file or the crate manifest', () => {
    expect(part('server/src/lib.rs')).toBe('server');
    expect(part('server/Cargo.toml')).toBe('server');
    expect(part('server/src/notes.txt')).toBeNull();
  });

  it('rebuilds the frontend for its sources, its catalogs and the manifest', () => {
    expect(part('ui/src/module.tsx')).toBe('ui');
    expect(part('locales/en.json')).toBe('ui');
    expect(part('locales/en/settings/advanced.json')).toBe('ui');
    expect(part('module.json')).toBe('ui');
  });

  it('repacks the bundle for the icon, which neither half compiles', () => {
    expect(part('icon.svg')).toBe('bundle');
    expect(part('icon.png')).toBe('bundle');
  });

  it('ignores what the build itself writes', () => {
    expect(part('ui/dist/remoteEntry.js')).toBeNull();
    expect(part('ui/node_modules/react/index.js')).toBeNull();
    expect(part('dist/dev/tv.acme.notes.kmod')).toBeNull();
    expect(part('.bundle/module.json')).toBeNull();
  });

  it('ignores a file outside the module', () => {
    expect(partOf(project, '/modules/tv.acme.other/ui/src/module.tsx')).toBeNull();
  });
});

describe('watchProject', () => {
  const stops: AbortController[] = [];
  const dirs: string[] = [];

  afterEach(() => {
    stops.splice(0).forEach((stop) => stop.abort());
    dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
  });

  const watched = (onSave: (part: string, file: string) => void) => {
    const dir = mkdtempSync(join(tmpdir(), 'kroma-watch-'));
    dirs.push(dir);
    mkdirSync(join(dir, 'ui', 'src'), { recursive: true });
    const stop = new AbortController();
    stops.push(stop);
    const roots = watchProject({ ...project, dir }, onSave, stop.signal);
    return { dir, roots };
  };

  it('watches only the folders the module has', () => {
    const { dir, roots } = watched(() => undefined);

    expect(roots).toEqual([join(dir, 'ui', 'src')]);
  });

  it('calls back once for a burst of saves to one part', async () => {
    const onSave = vi.fn();
    const { dir } = watched(onSave);
    const file = join(dir, 'ui', 'src', 'page.tsx');

    writeFileSync(file, 'one');
    writeFileSync(file, 'two');

    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith('ui', file));
    await new Promise((settle) => setTimeout(settle, 300));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});

const KEPT = { throwaway: false };
const loop = () => ({ request: vi.fn(), idle: vi.fn(() => Promise.resolve()) });

describe('finishDev', () => {
  it('installs the UI the page was shown when the installed copy lacks it', async () => {
    const dev = loop();
    vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await finishDev(dev, { stop: () => Promise.resolve(true) }, KEPT);

    expect(dev.request).toHaveBeenCalledWith(['ui']);
    expect(dev.idle).toHaveBeenCalled();
  });

  it('only waits for the builds when nothing was shown live', async () => {
    const dev = loop();

    await finishDev(dev, { stop: () => Promise.resolve(false) }, KEPT);
    await finishDev(dev, null, KEPT);

    expect(dev.request).not.toHaveBeenCalled();
    expect(dev.idle).toHaveBeenCalledTimes(2);
  });

  it('installs nothing on a throwaway server, which stops with kroma dev', async () => {
    const dev = loop();

    await finishDev(dev, { stop: () => Promise.resolve(true) }, { throwaway: true });

    expect(dev.request).not.toHaveBeenCalled();
    expect(dev.idle).toHaveBeenCalled();
  });
});
