import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const CORE_POINTS = join('server', 'crates', 'kroma', 'points', 'core.json');

/** Copies the core's point contract into `<to>/points/`, where `kroma point add`
 *  finds it outside this repository. */
export function stagePoints(repo: string, to: string): void {
  const out = join(to, 'points');
  mkdirSync(out, { recursive: true });
  copyFileSync(join(repo, CORE_POINTS), join(out, 'core.json'));
}
