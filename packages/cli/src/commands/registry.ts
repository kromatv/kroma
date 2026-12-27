import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import {
  buildDescriptor,
  buildIndex,
  buildModuleRecord,
  jsonSchema,
  type KnownVersions,
  type ModuleRecord,
  SCHEMA_NAMES,
  schemaPath,
  withReleaseDates,
} from '@kromatv/registry';
import type { Entry } from '../bundle/catalog';
import { type Bundle, readBundles, toEntries } from '../bundle/read';
import { workingDir } from '../project';
import { localSigner, type SignerSource } from '../publish/signing';

export interface RegistryOptions {
  from?: string;
  out?: string;
  base?: string;
  sign?: boolean;
  cwd?: string;
  signer?: SignerSource;
}

export function resolveDir(value: string | undefined, fallback: string, cwd: string): string {
  if (!value) {
    return join(cwd, fallback);
  }
  return isAbsolute(value) ? value : join(cwd, value);
}

/** What one registry tree describes: its display name, the URL it is served at,
 *  the current entry of every module, and the versions already published of each. */
export interface RegistryInput {
  name: string;
  base: string;
  modules: readonly Entry[];
  known?: (id: string) => KnownVersions | undefined;
}

function recordOf(entry: Entry, { known }: RegistryInput, now: string): ModuleRecord {
  const published = known?.(entry.id);
  const record = buildModuleRecord(entry, published);
  if (!known) {
    return record;
  }
  const versions = published?.versions ?? {};
  return withReleaseDates(record, (version) =>
    version in versions ? versions[version]?.releasedAt : now,
  );
}

/** Every RFC 110 document of a registry tree, by its path under the root, plus
 *  the schema-2 `catalog.json` mirror. */
export function registryDocuments(input: RegistryInput): Map<string, unknown> {
  const modules = [...input.modules];
  const now = new Date().toISOString();
  const documents = new Map<string, unknown>([
    ['catalog.json', { schema: 2, generatedAt: now, modules }],
    ['registry.json', buildDescriptor(input.name, input.base, modules)],
    ['index.json', buildIndex(modules)],
  ]);
  for (const entry of modules) {
    documents.set(`m/${entry.id}.json`, recordOf(entry, input, now));
  }
  for (const name of SCHEMA_NAMES) {
    const schema = jsonSchema(name);
    documents.set(schemaPath(name).replace(/^\//, ''), schema);
    documents.set(`schemas/${name}.json`, schema);
  }
  return documents;
}

/** A document as a registry serves it: pretty JSON with a final newline. */
export function documentText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function signedIfAsked(bundles: Bundle[], options: RegistryOptions): Bundle[] {
  if (!options.sign) {
    return bundles;
  }
  const source = options.signer ?? localSigner;
  const signer = source.load() ?? source.create();
  console.log(`signing with ${signer.publicKey} (${signer.from})`);
  return bundles.map((b) => signer.sign(b));
}

/** `kroma registry`: the packed bundles as a static RFC 110 registry, every
 *  field read out of the bundles themselves, under one base URL. */
export function registryCommand(options: RegistryOptions): number {
  const cwd = workingDir(options);
  const modulesDir = resolveDir(options.from, 'dist/modules', cwd);
  const outDir = resolveDir(options.out, 'dist/registry', cwd);
  const base = (options.base ?? '').replace(/\/$/, '');

  const bundles = signedIfAsked(readBundles(modulesDir), options);
  mkdirSync(outDir, { recursive: true });
  for (const b of bundles) {
    copyFileSync(b.path, join(outDir, b.file));
  }

  const modules = toEntries(bundles, () => base);
  for (const [rel, value] of registryDocuments({ name: 'KROMA modules', base, modules })) {
    const path = join(outDir, rel);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, documentText(value));
  }

  console.log(`registry: ${modules.length} module(s) -> ${outDir}`);
  for (const m of modules) {
    console.log(`  ${m.id}  v${m.version}`);
  }
  return 0;
}
