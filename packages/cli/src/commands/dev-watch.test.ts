import { mkdirSync, mkdtempSync, watch, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeIconFile } from '../icon/icon-file';
import type { Project } from '../project';
import { partOf, watchProject } from './dev-watch';

vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>();
  return { ...fs, watch: vi.fn(fs.watch) };
});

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

  it('rebuilds the component for a migration, and for the lock that names it', () => {
    expect(part('migrations/0002_pinned.sql')).toBe('server');
    expect(part('migrations/migrations.lock')).toBe('server');
    expect(part('migrations/README.md')).toBeNull();
  });

  it('rebuilds both halves for a contract, which each reads its types from', () => {
    expect(part('points/tv.kroma.torrents.json')).toBe('points');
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
    expect(part('ui/src/api.gen.ts')).toBeNull();
    expect(part('ui/src/messages.d.ts')).toBeNull();
    expect(part('ui/src/slots.d.ts')).toBeNull();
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
  });

  const watched = (onSave: (part: string, file: string) => void) => {
    const dir = mkdtempSync(join(tmpdir(), 'kroma-watch-'));
    dirs.push(dir);
    mkdirSync(join(dir, 'ui', 'src', 'pages'), { recursive: true });
    const stop = new AbortController();
    stops.push(stop);
    const roots = watchProject({ ...project, dir }, onSave, stop.signal);
    return { dir, roots };
  };

  it('watches only the folders the module has', () => {
    const { dir, roots } = watched(() => undefined);

    expect(roots).toEqual([join(dir, 'ui', 'src')]);
  });

  it('hears an icon the module did not have, and each one that replaces it', async () => {
    const onSave = vi.fn();
    const { dir } = watched(onSave);
    const file = join(dir, 'icon.svg');

    writeIconFile(dir, '<svg></svg>');
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    writeIconFile(dir, '<svg> </svg>');

    await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave).toHaveBeenLastCalledWith('bundle', file);
  });

  it('hears a save in a folder below the ones it watches', async () => {
    const onSave = vi.fn();
    const { dir } = watched(onSave);
    const file = join(dir, 'ui', 'src', 'pages', 'notes.tsx');

    writeFileSync(file, 'one');

    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith('ui', file));
  });

  it('builds the half a folder belongs to when the system does not say which file was saved', async () => {
    const onSave = vi.fn();
    const { dir } = watched(onSave);
    const sources = join(dir, 'ui', 'src');
    const heard = vi
      .mocked(watch)
      .mock.calls.find(([folder]) => folder === sources)
      ?.at(-1);

    Reflect.apply(Object(heard), undefined, ['change', null]);

    await vi.waitFor(() => expect(onSave.mock.calls).toEqual([['ui', sources]]));
  });

  it('calls back once for a burst of saves to one part, whatever the build writes beside it', async () => {
    const onSave = vi.fn();
    const { dir } = watched(onSave);
    const file = join(dir, 'ui', 'src', 'page.tsx');

    writeFileSync(join(dir, 'ui', 'src', 'api.gen.ts'), 'built');
    writeFileSync(file, 'one');
    writeFileSync(file, 'two');

    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith('ui', file));
    await new Promise((settle) => setTimeout(settle, 300));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
