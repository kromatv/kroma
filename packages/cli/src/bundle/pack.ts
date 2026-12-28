import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { constants, zstdCompressSync } from 'node:zlib';
import { catalogLayout } from '@kromatv/i18n/vite';
import { readCatalogs } from '@kromatv/i18n-tools';
import { POINTS_DIR } from '../point-files';
import type { Project } from '../project';
import { coreSchemaOf } from './core-engine';
import { interfaceOf } from './host-engine';
import { bundledManifest } from './recorded-engines';
import { deterministicTar } from './tar';

export interface PackInput {
  project: Project;
  /** The built component (`<bin>.wasm`), or `null` for a library module. */
  binPath: string | null;
  /** The built frontend (`remoteEntry.js` + chunks), or `null` when there is none. */
  feDir: string | null;
  outDir: string;
}

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

const zstd = (bytes: Uint8Array, level: number) =>
  zstdCompressSync(bytes, { params: { [constants.ZSTD_c_compressionLevel]: level } });

/** `<id>.kmod`: one bundle per module, the same on every platform. */
export function bundleName(id: string): string {
  return `${id}.kmod`;
}

function stageCatalogs(from: string, to: string): void {
  if (catalogLayout(from) === 'flat') {
    cpSync(from, to, {
      recursive: true,
      filter: (path) => path === from || path.endsWith('.json'),
    });
    return;
  }
  mkdirSync(to);
  for (const [locale, catalog] of Object.entries(readCatalogs({ dir: from, layout: 'folder' }))) {
    writeFileSync(join(to, `${locale}.json`), `${JSON.stringify(catalog, null, 2)}\n`);
  }
}

function stage(input: PackInput): { staging: string; entries: string[] } {
  const { project, binPath, feDir } = input;
  if (binPath && !binPath.endsWith('.wasm')) {
    throw new Error(`${project.manifest.id}: ${binPath} is not a WebAssembly component`);
  }
  const staging = join(project.dir, '.bundle');
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  writeFileSync(join(staging, 'module.json'), manifestOf(project, binPath));
  const entries = [
    'module.json',
    ...stageComponent(binPath, staging),
    ...stageIcons(project, staging),
    ...stageFrontend(feDir, staging),
    ...stageLocales(project, staging),
    ...stageContract(project, staging),
  ];
  return { staging, entries };
}

function manifestOf({ dir, manifest }: Project, binPath: string | null): string {
  const core = coreSchemaOf(manifest.storage?.core);
  return bundledManifest(readFileSync(join(dir, 'module.json'), 'utf8'), {
    host: binPath ? interfaceOf(readFileSync(binPath)) : null,
    core: core === null ? null : String(core),
  });
}

function stageComponent(binPath: string | null, staging: string): string[] {
  if (!binPath) {
    return [];
  }
  copyFileSync(binPath, join(staging, 'module.wasm'));
  return ['module.wasm'];
}

function stageIcons({ dir }: Project, staging: string): string[] {
  const icons = ['icon.svg', 'icon.png'].filter((icon) => existsSync(join(dir, icon)));
  for (const icon of icons) {
    copyFileSync(join(dir, icon), join(staging, icon));
  }
  return icons;
}

function stageFrontend(feDir: string | null, staging: string): string[] {
  if (!feDir || !existsSync(feDir)) {
    return [];
  }
  cpSync(feDir, join(staging, 'fe'), { recursive: true });
  return ['fe'];
}

function stageLocales({ dir }: Project, staging: string): string[] {
  const catalogs = join(dir, 'locales');
  if (!existsSync(catalogs)) {
    return [];
  }
  stageCatalogs(catalogs, join(staging, 'locales'));
  return ['locales'];
}

function stageContract({ dir, manifest }: Project, staging: string): string[] {
  const own = join(POINTS_DIR, `${manifest.id}.json`);
  if (!existsSync(join(dir, own))) {
    return [];
  }
  mkdirSync(join(staging, POINTS_DIR));
  copyFileSync(join(dir, own), join(staging, own));
  return [POINTS_DIR];
}

function tarOf(input: PackInput): { tar: Uint8Array; file: string; path: string } {
  const { staging, entries } = stage(input);
  mkdirSync(input.outDir, { recursive: true });
  const tar = deterministicTar(staging, entries);
  rmSync(staging, { recursive: true, force: true });
  const file = bundleName(input.project.manifest.id);
  return { tar, file, path: join(input.outDir, file) };
}

export interface Packed {
  path: string;
  file: string;
  /** False when the tar matched the last pack and the file was left as it was. */
  changed: boolean;
}

/**
 * Stages a module's bundle and writes `<out>/<id>.kmod` beside a `.sha256`
 * sidecar. The tar is deterministic, so an unchanged module hashes to what is
 * on disk already and skips the slow level-19 recompression.
 */
export function packBundle(input: PackInput): Packed {
  const { tar, file, path } = tarOf(input);
  const stamp = `${path}.tarsha`;
  const tarSha = sha256(tar);
  if (existsSync(path) && existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === tarSha) {
    return { path, file, changed: false };
  }
  const bytes = zstd(tar, 19);
  writeFileSync(path, bytes);
  writeFileSync(stamp, `${tarSha}\n`);
  writeFileSync(`${path}.sha256`, `${sha256(bytes)}  ${file}\n`);
  return { path, file, changed: true };
}

/** A quick, uncompressed-ish bundle for the dev loop: the same tar, zstd at a
 *  level that costs milliseconds rather than seconds. */
export function packForDev(input: PackInput): Packed {
  const { tar, file, path } = tarOf(input);
  writeFileSync(path, zstd(tar, 1));
  return { path, file, changed: true };
}
