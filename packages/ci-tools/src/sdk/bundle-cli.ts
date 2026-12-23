import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { $ } from 'bun';

/** The one thing the CLI cannot carry: Vite's bundler is a native binary. */
const CLI_EXTERNAL = ['vite'];

/** The `kroma` CLI as one file, every dependency but Vite bundled in. */
export async function bundleCli(from: string, to: string): Promise<void> {
  const externals = CLI_EXTERNAL.flatMap((name) => ['--external', name]);
  const built = await $`bun build src/cli.ts --target bun --outdir ${join(to, 'dist')} ${externals}`
    .cwd(from)
    .nothrow()
    .quiet();
  if (built.exitCode !== 0) {
    throw new Error(`${from}: bundling the CLI failed:\n${built.stderr.toString()}`);
  }
  for (const tree of ['templates', 'examples']) {
    cpSync(join(from, tree), join(to, tree), { recursive: true });
  }
}
