import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';
import { oneByOne } from '../one-by-one';
import {
  type Author,
  buildModule,
  checkCoreCrates,
  checkModule,
  createModule,
  createRepository,
  installRunner,
  tarballIn,
} from './smoke-author';
import { MESSAGES_PROBE, TYPES_PROBE } from './smoke-probes';

const OTHERS: readonly (readonly [string, readonly string[]])[] = [
  ['tv.kroma.smoke-notes', ['--storage']],
  ['tv.kroma.smoke-server', ['--kind', 'server']],
  ['tv.kroma.smoke-page', ['--kind', 'ui']],
  ['tv.kroma.smoke-tonight', ['--example', 'tonight']],
  ['tv.kroma.smoke-bedtime', ['--example', 'bedtime']],
  ['tv.kroma.smoke-diary', ['--example', 'diary']],
  ['tv.kroma.smoke-dim', ['--example', 'dim']],
  ['tv.kroma.smoke-next', ['--example', 'next']],
  ['tv.kroma.smoke-week', ['--example', 'week']],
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
  await $`bun run kroma icon --icon bell --ground iris`.cwd(project);
  await checkModule(author, project);
  await $`bun run kroma i18n sync`.cwd(project);
  await $`bun run kroma i18n check`.cwd(project);
  if (author.rust) {
    await buildModule(project, id);
    await checkCoreCrates(author, project);
  }
  const installed = await $`du -sm ${join(project, 'node_modules')}`.text();
  const [size] = installed.trim().split('\t');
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
    await checkModule(author, await createRepository(author, 'tv.kroma.smoke-shared'));
    console.log('sdk smoke: a repository of several modules started and checked');
    await oneByOne(OTHERS, async ([id, flags]) => {
      await checkModule(author, await createModule(author, id, flags));
      console.log(`sdk smoke: ${id} scaffolded and checked`);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
