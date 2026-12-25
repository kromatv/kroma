import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Manifest, MODULE_SCHEMA_VERSION } from '@kromatv/registry';
import { packBundle } from './bundle/pack';

/** The smallest manifest the registry takes, with what a test names over it. */
export function manifestOf(over: Partial<Manifest> = {}): Manifest {
  return {
    schemaVersion: MODULE_SCHEMA_VERSION,
    id: 'tv.acme.notes',
    name: 'Notes',
    version: '0.1.0',
    ...over,
  };
}

/** Writes a file and every folder above it; an object is written as JSON. */
export function put(at: string, content: string | object = ''): void {
  mkdirSync(dirname(at), { recursive: true });
  writeFileSync(at, typeof content === 'string' ? content : JSON.stringify(content));
}

/** Packs a module that is a manifest and an icon at most, as `kroma build` would. */
export function packLibrary(dir: string, manifest: Manifest, outDir: string) {
  put(join(dir, 'module.json'), manifest);
  const project = { dir, manifest, server: null, ui: null };
  return packBundle({ project, binPath: null, feDir: null, outDir });
}
