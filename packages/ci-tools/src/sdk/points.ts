import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const CORE_POINTS = join('server', 'crates', 'kroma', 'points', 'core.json');

/** Copies each first-party definer's point contract, and the core's, into
 *  `<to>/points/`: what `kroma point add` copies when the module is not in this
 *  repository. Returns the file names it staged. */
export function stagePoints(repo: string, to: string): string[] {
  const out = join(to, 'points');
  mkdirSync(out, { recursive: true });
  const modules = join(repo, 'modules');
  const sources = new Map<string, string>(
    readdirSync(modules).map((id) => [`${id}.json`, join(modules, id, 'points', `${id}.json`)]),
  );
  sources.set('core.json', join(repo, CORE_POINTS));
  const staged = [...sources].filter(([, from]) => existsSync(from));
  for (const [name, from] of staged) {
    copyFileSync(from, join(out, name));
  }
  return staged.map(([name]) => name).sort((a, b) => a.localeCompare(b));
}
