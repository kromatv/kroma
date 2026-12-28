import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { $ } from 'bun';
import { z } from 'zod';
import { SDK } from './manifest';

const PackageJson = z
  .object({
    dependencies: z.record(z.string(), z.string()).default({}),
    devDependencies: z.record(z.string(), z.string()).default({}),
  })
  .loose();

/** The staged SDK tarball in `out`. */
export function tarballIn(out: string): string {
  const stem = SDK.replace('@', '').replace('/', '-');
  const file = readdirSync(out).find((f) => f.startsWith(`${stem}-`) && f.endsWith('.tgz'));
  if (!file) {
    throw new Error(`sdk smoke: no ${SDK} tarball in ${out}; run \`sdk stage\` first`);
  }
  return join(out, file);
}

/** Points the scaffold's SDK dependency at the staged tarball, so nothing is
 *  fetched from the registry it will come from once published. */
export function wireToTarball(manifest: string, tarball: string): string {
  const pkg = PackageJson.parse(JSON.parse(manifest));
  for (const table of [pkg.dependencies, pkg.devDependencies]) {
    if (SDK in table) {
      table[SDK] = `file:${tarball}`;
    }
  }
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

/** Someone writing a module: an empty folder, the staged SDK, and whether they
 *  have a Rust toolchain. */
export interface Author {
  dir: string;
  tarball: string;
  rust: boolean;
}

/** The `kroma` a person runs before they have a project: the SDK installed
 *  alone, from the tarball. */
export async function installRunner({ dir, tarball }: Author): Promise<void> {
  const runner = join(dir, 'runner');
  mkdirSync(runner);
  writeFileSync(
    join(runner, 'package.json'),
    JSON.stringify({ name: 'runner', devDependencies: { [SDK]: `file:${tarball}` } }),
  );
  await $`bun install`.cwd(runner);
}

async function installOnTarball(project: string, tarball: string): Promise<void> {
  const manifest = join(project, 'package.json');
  writeFileSync(manifest, wireToTarball(readFileSync(manifest, 'utf8'), tarball));
  await $`bun install`.cwd(project);
}

/** A repository from `kroma init`, installed with the tarball, and the module
 *  `id` that `kroma create` adds to it. */
export async function createRepository({ dir, tarball }: Author, id: string): Promise<string> {
  const repository = join(dir, 'several-modules');
  await $`bun run kroma init ${repository} --no-install`.cwd(join(dir, 'runner'));
  await installOnTarball(repository, tarball);
  await $`bun run kroma create ${id} --yes`.cwd(repository);
  return repository;
}

/** A project from `kroma create`, installed with the tarball in place of the
 *  SDK it would take from the registry. */
export async function createModule(
  { dir, tarball }: Author,
  id: string,
  flags: readonly string[],
): Promise<string> {
  const project = join(dir, id);
  await $`bun run kroma create ${project} --id ${id} --yes --no-install ${flags}`.cwd(
    join(dir, 'runner'),
  );
  await installOnTarball(project, tarball);
  if (existsSync(join(project, 'node_modules', 'react-native'))) {
    throw new Error(`${id} installed react-native: the SDK must carry its types`);
  }
  return project;
}

/** Checks a project and runs its tests, all but the Rust halves without a
 *  toolchain. */
export async function checkModule({ dir, rust }: Author, project: string): Promise<void> {
  const env = { ...process.env, KMOD_TARGET_DIR: join(dir, 'target') };
  const halves = rust ? [] : ['--no-rust'];
  await $`bun run kroma check ${halves}`.cwd(project).env(env);
  await $`bun run kroma test ${halves}`.cwd(project).env(env);
}

/** Builds a project's bundle, as `kroma build` leaves it. */
export async function buildModule(project: string, id: string): Promise<void> {
  await $`bun run kroma build`.cwd(project);
  const bundle = join(project, 'dist', 'modules', `${id}.kmod`);
  if (!existsSync(bundle)) {
    throw new Error(`sdk smoke: kroma build left no bundle at ${bundle}`);
  }
}

/** Compiles the SDK with the core's crates, which no scaffold turns on. */
export async function checkCoreCrates({ dir }: Author, project: string): Promise<void> {
  const crate = join('node_modules', SDK, 'rust', 'kroma-module-sdk', 'Cargo.toml');
  const env = { ...process.env, CARGO_TARGET_DIR: join(dir, 'target') };
  await $`cargo check --manifest-path ${crate} --features requests --target wasm32-wasip2`
    .cwd(project)
    .env(env);
}
