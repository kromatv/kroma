import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { embeds, uncovered, warmUpCopies } from './embeds';
import { root } from '../root';

const CRATES = 'server/crates';

async function rustPaths(): Promise<string[]> {
  const glob = new Bun.Glob('**/*.rs');
  const files = await Array.fromAsync(glob.scan({ cwd: join(root, CRATES), onlyFiles: true }));
  return files.filter((file) => !file.includes('/target/')).map((file) => `${CRATES}/${file}`);
}

async function rustSources(): Promise<Record<string, string>> {
  const found = await rustPaths();
  const read = await Promise.all(
    found.map(async (path) => [path, await readFile(join(root, path), 'utf8')] as const),
  );
  return Object.fromEntries(read);
}

/**
 * `bun run ci embeds`: the server Dockerfile compiles the workspace once with
 * a stub main to warm its dependency cache, and a crate that embeds a file
 * under `packages/` at compile time needs that file copied before then. This
 * fails when one is not, naming it, so the image never breaks on a deploy.
 */
export async function main(): Promise<void> {
  const dockerfile = await readFile(join(root, 'server/Dockerfile'), 'utf8');
  const copies = warmUpCopies(dockerfile);
  const missing = uncovered(embeds(await rustSources()), copies);
  if (missing.length === 0) {
    console.log(
      `every compile-time embed is in place for the warm-up build (${copies.length} copies)`,
    );
    return;
  }
  for (const e of missing) {
    console.error(
      `::error file=${e.from}::embeds ${e.path}, which no warm-up COPY in server/Dockerfile puts in place`,
    );
  }
  throw new Error(`${missing.length} embed(s) missing from the Dockerfile warm-up stage`);
}
