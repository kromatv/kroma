import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';
import { oneByOne } from '../one-by-one';
import { type Author, checkModule, createModule, installRunner, tarballIn } from './smoke-author';
import { MESSAGES_PROBE, TYPES_PROBE } from './smoke-probes';

/** Every other project `kroma create` writes, by the flags that ask for it. */
const OTHERS: readonly (readonly [string, readonly string[]])[] = [
  ['tv.kroma.smoke-notes', ['--storage']],
  ['tv.kroma.smoke-server', ['--kind', 'server']],
  ['tv.kroma.smoke-page', ['--kind', 'ui']],
  ['tv.kroma.smoke-tonight', ['--example', 'tonight']],
];

export interface SmokeOptions {
  out: string;
  /** Build the module's server too (needs a Rust toolchain); off keeps it to types. */
  rust: boolean;
}

async function smokeDefault(author: Author): Promise<void> {
  const id = 'tv.kroma.smoke';
  const project = await createModule(author, id, ['--description', 'SDK smoke test']);
  writeFileSync(join(project, 'ui', 'src', 'types-probe.ts'), TYPES_PROBE);
  writeFileSync(join(project, 'ui', 'src', 'messages-probe.ts'), MESSAGES_PROBE);
  await checkModule(author, project);
  await $`bun x kroma i18n sync`.cwd(project);
  await $`bun x kroma i18n check`.cwd(project);
  if (author.rust) {
    await $`bun x kroma build`.cwd(project);
    const bundle = join(project, 'dist', 'modules', `${id}.kmod`);
    if (!existsSync(bundle)) {
      throw new Error(`sdk smoke: kroma build left no bundle at ${bundle}`);
    }
  }
  const installed = await $`du -sm ${join(project, 'node_modules')}`.text();
  const size = installed.trim().split('\t')[0] ?? '?';
  console.log(`sdk smoke: ${id} scaffolded, installed (${size} MB) and checked`);
}

/**
 * The staged SDK, used the way an author will: install it in a fresh
 * directory, scaffold each kind of module with its `kroma` bin, install the
 * module from the tarball alone, check it, run its tests, and (with `rust`)
 * build the bundle.
 */
export async function smoke(options: SmokeOptions): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-sdk-smoke-'));
  const author: Author = { dir, tarball: tarballIn(options.out), rust: options.rust };
  try {
    await installRunner(author);
    await smokeDefault(author);
    await oneByOne(OTHERS, async ([id, flags]) => {
      await checkModule(author, await createModule(author, id, flags));
      console.log(`sdk smoke: ${id} scaffolded and checked`);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
