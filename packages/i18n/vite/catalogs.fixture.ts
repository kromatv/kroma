import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A catalog folder on disk, holding `files` as JSON. */
export function catalogFolder(files: Record<string, object>): string {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-catalogs-'));
  for (const [path, content] of Object.entries(files)) {
    saveCatalog(dir, path, content);
  }
  return dir;
}

export function saveCatalog(dir: string, path: string, content: object): void {
  const full = join(dir, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, JSON.stringify(content));
}
