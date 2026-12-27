import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { expect, it } from 'vitest';
import { type StandIn, standIns } from './stand-ins';

async function built(files: Readonly<Record<string, StandIn>>): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-stand-ins-'));
  writeFileSync(join(dir, 'heavy.js'), "export const heavy = 'every drawing';");
  writeFileSync(join(dir, 'main.js'), "export { heavy } from './heavy.js';");
  const output = await build({
    root: dir,
    configFile: false,
    logLevel: 'silent',
    plugins: [standIns(files)],
    build: { write: false, lib: { entry: join(dir, 'main.js'), formats: ['es'] } },
  });
  return JSON.stringify(output);
}

it('builds with what a file named by the end of its path becomes', async () => {
  const output = await built({ '/heavy.js': (source) => source.replace('every', 'no') });

  expect(output).toContain('no drawing');
  expect(output).not.toContain('every drawing');
});

it('fails a build that no longer holds a file it replaces', async () => {
  await expect(built({ '/moved.js': () => '' })).rejects.toThrow(
    'no source file ends with /moved.js',
  );
});
