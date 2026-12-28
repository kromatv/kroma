import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { put } from '../module-files.fixture';
import type { Project } from '../project';
import { readTableVersions } from './core-engine';
import { bundleName, type PackInput, packBundle, packForDev } from './pack';
import { tarNames, tarRead, toTar } from './tar';

function fixture(): PackInput {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-pack-'));
  mkdirSync(join(dir, 'fe'), { recursive: true });
  const manifest = { schemaVersion: 3, id: 'tv.kroma.notes', name: 'Notes', version: '1.2.0' };
  put(join(dir, 'module.json'), manifest);
  writeFileSync(join(dir, 'icon.svg'), '<svg/>');
  writeFileSync(join(dir, 'kroma-module-notes.wasm'), '\0asm component');
  writeFileSync(join(dir, 'fe', 'remoteEntry.js'), 'export default 1;');
  writeFileSync(join(dir, 'fe', 'native.js'), 'exports.default = 1;');
  const project: Project = { dir, manifest, server: null, ui: null };
  return {
    project,
    binPath: join(dir, 'kroma-module-notes.wasm'),
    feDir: join(dir, 'fe'),
    outDir: `${dir}-dist`,
  };
}

function catalog(input: PackInput, path: string, text: string): void {
  const full = join(input.project.dir, 'locales', path);
  put(full, text);
}

const bytesOf = (path: string) => new Uint8Array(readFileSync(path));
const carriedLocales = (tar: Uint8Array) =>
  tarNames(tar).filter((name) => name.startsWith('locales/'));
const textOf = (tar: Uint8Array, name: string) =>
  Buffer.from(tarRead(tar, name) ?? []).toString('utf8');
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

describe('bundleName', () => {
  it('names every bundle after its module id alone, the same for every platform', () => {
    expect(bundleName('tv.kroma.notes')).toBe('tv.kroma.notes.kmod');
  });
});

describe('packBundle', () => {
  it('carries the contract the module defines, and no copy of another module', () => {
    const input = fixture();
    put(join(input.project.dir, 'points', 'tv.kroma.notes.json'), '{"definer":"tv.kroma.notes"}');
    put(join(input.project.dir, 'points', 'tv.kroma.torrents.json'), '{}');

    const tar = toTar(bytesOf(packBundle(input).path));

    expect(tarNames(tar).filter((name) => name.startsWith('points/tv.'))).toEqual([
      'points/tv.kroma.notes.json',
    ]);
    expect(textOf(tar, 'points/tv.kroma.notes.json')).toBe('{"definer":"tv.kroma.notes"}');
  });

  it('records the interface the component imports in the manifest it carries', () => {
    const input = fixture();
    const authored = { ...input.project.manifest, engines: { server: '>=0.1.40' } };
    put(join(input.project.dir, 'module.json'), authored);
    writeFileSync(input.binPath ?? '', '\0asm kroma:module/net@0.2.0');

    const packed = packBundle(input);

    const carried = tarRead(toTar(bytesOf(packed.path)), 'module.json');
    expect(JSON.parse(Buffer.from(carried ?? []).toString('utf8')).engines).toEqual({
      server: '>=0.1.40',
      host: '0.2.0',
    });
  });

  it('records the core schema a module with a core grant needs', () => {
    const input = fixture();
    const grant = { core: { read: ['downloads', 'users.username'] } };
    const authored = { ...input.project.manifest, engines: { server: '>=0.1.40' }, storage: grant };
    put(join(input.project.dir, 'module.json'), authored);
    input.project.manifest = authored;

    const packed = packBundle(input);

    const carried = JSON.parse(textOf(toTar(bytesOf(packed.path)), 'module.json'));
    const { tables } = readTableVersions();
    const newest = Math.max(tables.downloads?.changed ?? 0, tables.users?.changed ?? 0);
    expect(carried.engines.core).toBe(String(newest));
  });

  it('records no core schema for a module without a core grant', () => {
    const input = fixture();
    const authored = { ...input.project.manifest, engines: { server: '>=0.1.40' } };
    put(join(input.project.dir, 'module.json'), authored);

    const packed = packBundle(input);

    const carried = JSON.parse(textOf(toTar(bytesOf(packed.path)), 'module.json'));
    expect(carried.engines).toEqual({ server: '>=0.1.40' });
  });

  it('holds the manifest, the component, the icon and the frontend, native script included', () => {
    const input = fixture();

    const packed = packBundle(input);

    expect(packed.file).toBe('tv.kroma.notes.kmod');
    expect(tarNames(toTar(bytesOf(packed.path)))).toEqual([
      'fe/',
      'fe/native.js',
      'fe/remoteEntry.js',
      'icon.svg',
      'module.json',
      'module.wasm',
    ]);
  });

  it('packs the component under the one name the server reads, whatever cargo called it', () => {
    const input = fixture();

    const packed = packBundle(input);

    const component = tarRead(toTar(bytesOf(packed.path)), 'module.wasm');
    expect(Buffer.from(component ?? []).toString('utf8')).toBe('\0asm component');
  });

  it('refuses a server build that is not a component, naming the module', () => {
    const input = fixture();
    writeFileSync(join(input.project.dir, 'module'), 'ELF');

    expect(() => packBundle({ ...input, binPath: join(input.project.dir, 'module') })).toThrow(
      /tv\.kroma\.notes: .*module is not a WebAssembly component/,
    );
  });

  it('carries the module’s catalogs, which the server renders its notifications from', () => {
    const input = fixture();
    put(join(input.project.dir, 'locales', 'en.json'), '{}');
    writeFileSync(join(input.project.dir, 'locales', 'notes.md'), 'draft');

    const packed = packBundle(input);

    const names = tarNames(toTar(bytesOf(packed.path)));
    expect(names).toContain('locales/en.json');
    expect(names).not.toContain('locales/notes.md');
  });

  it('copies one file per language byte for byte, and leaves its lock behind', () => {
    const input = fixture();
    const written = '{"b": "B",\n\t"a": "A"}';
    catalog(input, 'en.json', written);
    catalog(input, 'fr.json', '{}');
    catalog(input, 'fr.lock', '{}');

    const tar = toTar(bytesOf(packBundle(input).path));

    expect(carriedLocales(tar)).toEqual(['locales/', 'locales/en.json', 'locales/fr.json']);
    expect(textOf(tar, 'locales/en.json')).toBe(written);
  });

  it('packs a folder per language as one file per language, its files merged in path order', () => {
    const input = fixture();
    catalog(input, 'en/settings/advanced.json', '{"settings.port": "Port"}');
    catalog(input, 'en/settings.json', '{"settings.title": "Settings"}');
    catalog(input, 'en/nav.json', '{"nav.title": "Notes", "nav.back": "Back"}');
    catalog(input, 'fr/nav.json', '{"nav.back": "Retour"}');

    const tar = toTar(bytesOf(packBundle(input).path));

    expect(carriedLocales(tar)).toEqual(['locales/', 'locales/en.json', 'locales/fr.json']);
    expect(textOf(tar, 'locales/en.json')).toBe(
      '{\n  "nav.title": "Notes",\n  "nav.back": "Back",\n  "settings.title": "Settings",\n  "settings.port": "Port"\n}\n',
    );
    expect(textOf(tar, 'locales/fr.json')).toBe('{\n  "nav.back": "Retour"\n}\n');
  });

  it('packs neither the lock of a language folder nor the notes beside the folders', () => {
    const input = fixture();
    catalog(input, 'en/nav.json', '{"nav.title": "Notes"}');
    catalog(input, 'en/i18n.lock', '{"version": 1, "messages": {}}');
    catalog(input, 'notes.json', '{"*": "A note."}');

    const tar = toTar(bytesOf(packBundle(input).path));

    expect(carriedLocales(tar)).toEqual(['locales/', 'locales/en.json']);
  });

  it('packs the manifest byte for byte as it was written', () => {
    const input = fixture();

    const packed = packBundle(input);

    const bundled = tarRead(toTar(bytesOf(packed.path)), 'module.json');
    expect(Buffer.from(bundled ?? []).toString('utf8')).toBe(
      readFileSync(join(input.project.dir, 'module.json'), 'utf8'),
    );
  });

  it('leaves nothing staged in the module directory', () => {
    const input = fixture();

    packBundle(input);

    expect(existsSync(join(input.project.dir, '.bundle'))).toBe(false);
  });

  it('writes the hash of the bundle and the hash of the tar beside it', () => {
    const input = fixture();

    const packed = packBundle(input);

    const bytes = bytesOf(packed.path);
    expect(readFileSync(`${packed.path}.sha256`, 'utf8')).toBe(`${sha(bytes)}  ${packed.file}\n`);
    expect(readFileSync(`${packed.path}.tarsha`, 'utf8').trim()).toBe(sha(toTar(bytes)));
  });

  it('leaves the bundle as it is when the tar has not moved', () => {
    const input = fixture();
    const first = packBundle(input);
    const before = bytesOf(first.path);

    const again = packBundle(input);

    expect(again.changed).toBe(false);
    expect(bytesOf(again.path)).toEqual(before);
  });

  it('repacks once a file inside the module changes', () => {
    const input = fixture();
    packBundle(input);
    writeFileSync(join(input.project.dir, 'icon.svg'), '<svg viewBox="0 0 1 1"/>');

    const again = packBundle(input);

    expect(again.changed).toBe(true);
    expect(readFileSync(`${again.path}.tarsha`, 'utf8').trim()).toBe(
      sha(toTar(bytesOf(again.path))),
    );
  });

  it('packs a library module with no component in it, under the same name', () => {
    const input = fixture();

    const packed = packBundle({ ...input, binPath: null });

    expect(packed.file).toBe('tv.kroma.notes.kmod');
    expect(tarNames(toTar(bytesOf(packed.path)))).not.toContain('module.wasm');
  });
});

describe('packForDev', () => {
  it('writes every time, and no hash sidecars, so a dev loop never short-circuits', () => {
    const input = fixture();

    packForDev(input);
    const packed = packForDev(input);

    expect(packed.changed).toBe(true);
    expect(existsSync(`${packed.path}.tarsha`)).toBe(false);
    expect(tarNames(toTar(bytesOf(packed.path)))).toEqual([
      'fe/',
      'fe/native.js',
      'fe/remoteEntry.js',
      'icon.svg',
      'module.json',
      'module.wasm',
    ]);
    expect(existsSync(`${packed.path}.sha256`)).toBe(false);
  });
});
