import { $ } from 'bun';

/** What the host shares with a module's page, built from source into `to` as
 *  modules a test runner loads, with the Vitest configuration that points a
 *  test at them. */
export async function buildTestHost(from: string, to: string): Promise<void> {
  const config = 'vite.testing.config.ts';
  const built = await $`bun x vite build --config ${config} --outDir ${to} --emptyOutDir`
    .cwd(from)
    .nothrow()
    .quiet();
  if (built.exitCode !== 0) {
    throw new Error(`${from}: building the test host failed:\n${built.stderr.toString()}`);
  }
}
