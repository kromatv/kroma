import { vi } from 'vitest';

vi.mock('node:os', async (original) => {
  const os = await original<typeof import('node:os')>();
  const files = await import('node:fs');
  const home = files.mkdtempSync(`${os.tmpdir()}/kroma-trials-home-`);
  return { ...os, homedir: () => home };
});

/** The home folder of the tests of a file, which is not the one of the person who runs them. */
export async function emptyHome(): Promise<string> {
  const { homedir } = await import('node:os');
  return homedir();
}
