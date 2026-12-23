import { type Dirent, readdirSync } from 'node:fs';
import { join } from 'node:path';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'target', '.cache']);

const isHidden = (entry: Dirent) => entry.name.startsWith('.') && entry.name !== '.github';

/** Every file under `dir` a person could have written: no hidden, installed or built tree. */
export function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !isHidden(entry))
    .flatMap((entry) => {
      const path = join(dir, entry.name);
      if (!entry.isDirectory()) {
        return [path];
      }
      return SKIP_DIRS.has(entry.name) ? [] : sourceFiles(path);
    });
}
