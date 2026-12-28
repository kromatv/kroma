import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { $ } from 'bun';
import { oneByOne } from '../one-by-one';
import { root } from '../root';
import { bundleCli } from './bundle-cli';
import { changelog } from './changelog';
import { declareDomains } from './client-domains';
import { emitDeclarations } from './emit-declarations';
import { inlineIconNames } from './icon-names';
import { BUILT_IN, PackageJson, sdkManifest, tsconfigPreset } from './manifest';
import { shipMessageKeys } from './message-keys';
import { stagePoints } from './points';
import { stageReactNativeTypes } from './react-native-types';
import { vendorRust } from './vendor-rust';
import { buildIconStudio, buildTestHost } from './vite-build';

const CORE_TABLE_VERSIONS = 'server/crates/kroma-db/src/schema/table_versions.json';

const FINISHES = new Map<string, (from: string, typesDir: string) => void>([
  ['ui', inlineIconNames],
  ['core', shipMessageKeys],
  ['client', declareDomains],
]);

const packageDir = (dir: string) => join(root, 'packages', dir);

function readManifest(dir: string): PackageJson {
  return PackageJson.parse(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')));
}

async function stageTypes(types: string): Promise<[string, PackageJson][]> {
  const manifests = await oneByOne(BUILT_IN, async ([dir]): Promise<[string, PackageJson]> => {
    const from = packageDir(dir);
    await emitDeclarations(from, join(types, dir));
    FINISHES.get(dir)?.(from, join(types, dir));
    return [dir, readManifest(from)];
  });
  stageReactNativeTypes(packageDir('ui'), join(types, 'react-native'));
  return manifests;
}

function writeManifests(
  to: string,
  version: string,
  manifests: ReadonlyArray<[string, PackageJson]>,
): void {
  const cliDir = packageDir('cli');
  const preset = readFileSync(join(cliDir, 'tsconfig.module.json'), 'utf8');
  writeFileSync(
    join(to, 'package.json'),
    sdkManifest(readManifest(packageDir('module-sdk')), manifests, readManifest(cliDir), version),
  );
  writeFileSync(join(to, 'tsconfig.module.json'), tsconfigPreset(preset, manifests));
}

function copyWhenThere(from: string, to: string): void {
  if (existsSync(from)) {
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
  }
}

async function pack(to: string, out: string): Promise<string> {
  const packed = await $`bun pm pack --destination ${out} --quiet`.cwd(to).text();
  const file = packed.trim().split('\n').pop() ?? '';
  const path = join(out, file.split('/').pop() ?? file);
  if (!existsSync(path)) {
    throw new Error(`bun pm pack produced no tarball at ${path}`);
  }
  return path;
}

export interface StageOptions {
  version: string;
  out: string;
}

/**
 * Assembles the one public package under `out/stage` and packs it into `out/`:
 * the declarations of every built-in package under `types/<dir>/`, the
 * tsconfig preset that maps their names onto them, the host a page test runs
 * against under `testing/`, the icon studio's page under `studio/`, the Rust
 * crates under `rust/`, the CLI under `dist/`, its templates, the point
 * contracts under `points/`, and one manifest for all of it. The one tarball a
 * module needs.
 */
export async function stage(options: StageOptions): Promise<string> {
  const { version, out } = options;
  rmSync(out, { recursive: true, force: true });
  const to = join(out, 'stage', 'sdk');
  mkdirSync(to, { recursive: true });

  const manifests = await stageTypes(join(to, 'types'));
  await bundleCli(packageDir('cli'), to);
  await buildTestHost(packageDir('module-sdk'), join(to, 'testing'));
  await buildIconStudio(packageDir('icon-studio'), join(to, 'studio'));
  vendorRust({ serverDir: join(root, 'server'), outDir: join(to, 'rust'), version });
  copyFileSync(join(root, CORE_TABLE_VERSIONS), join(to, 'table_versions.json'));
  stagePoints(root, to);
  writeManifests(to, version, manifests);
  writeFileSync(join(to, 'CHANGELOG.md'), await changelog(root, version));
  copyWhenThere(join(packageDir('cli'), 'README.md'), join(to, 'README.md'));
  const schema = 'schema/catalog.schema.json';
  copyWhenThere(join(packageDir('i18n'), schema), join(to, schema));

  const path = await pack(to, out);
  rmSync(join(out, 'stage'), { recursive: true, force: true });
  return path;
}
