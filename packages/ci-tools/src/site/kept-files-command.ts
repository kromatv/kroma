import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { $ } from 'bun';
import { root } from '../root';
import { keepFiles, KeptKeys, type KeptStore } from './kept-files';
import { keptSite } from './kept-sites';

const BINDING = 'KEPT_FILES';

function storeOf(site: string, build: string): KeptStore {
  return {
    list: async () => {
      const listed = await $`bun run wrangler kv key list --binding ${BINDING} --remote`
        .cwd(site)
        .quiet();
      return KeptKeys.parse(listed.json());
    },
    put: async (entries) => {
      const folder = await mkdtemp(join(tmpdir(), 'kept-files-'));
      const list = join(folder, 'files.json');
      await writeFile(list, JSON.stringify(entries));
      await $`bun run wrangler kv bulk put ${list} --binding ${BINDING} --remote`.cwd(site);
      await rm(folder, { recursive: true });
    },
    read: async (name) => {
      const file = Bun.file(join(build, name));
      return { name, type: file.type, bytes: await file.bytes() };
    },
  };
}

/**
 * `bun run ci kept-files <site directory>`: copies the hashed files of a built site to the KV
 * namespace its Worker binds as `KEPT_FILES`. Run it before the deploy: while Cloudflare moves
 * its servers to the new version, a page of one version asks for its files at a server that has
 * the other, and the Worker answers those from here.
 */
export async function main([directory = '']: string[]): Promise<void> {
  const { build: folder, days } = keptSite(directory);
  const site = resolve(root, directory);
  const build = join(site, folder);
  const files = await Array.fromAsync(new Bun.Glob('assets/**/*').scan(build));
  const copied = await keepFiles(files, storeOf(site, build), {
    now: Math.floor(Date.now() / 1000),
    days,
  });
  console.log(`${files.length} files in the build, ${copied.length} copied`);
}
