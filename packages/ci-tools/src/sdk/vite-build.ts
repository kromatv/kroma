import { $ } from 'bun';

interface ViteBuild {
  from: string;
  to: string;
  config: string;
  what: string;
}

async function viteBuild({ from, to, config, what }: ViteBuild): Promise<void> {
  const built = await $`bun x vite build --config ${config} --outDir ${to} --emptyOutDir`
    .cwd(from)
    .nothrow()
    .quiet();
  if (built.exitCode !== 0) {
    throw new Error(`${from}: building ${what} failed:\n${built.stderr.toString()}`);
  }
}

/** What the host shares with a module's page, built from source into `to` as
 *  modules a test runner loads, with the Vitest configuration that points a
 *  test at them. */
export const buildTestHost = (from: string, to: string): Promise<void> =>
  viteBuild({ from, to, config: 'vite.testing.config.ts', what: 'the test host' });

/** The page `kroma icon` opens, built into `to` with the icons it offers
 *  offline. */
export const buildIconStudio = (from: string, to: string): Promise<void> =>
  viteBuild({ from, to, config: 'vite.config.ts', what: 'the icon studio' });
