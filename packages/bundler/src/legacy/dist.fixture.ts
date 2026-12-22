import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A built package on disk, holding `files` by their path under it. */
export function dist(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-dist-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return { dir, read: (path: string) => readFileSync(join(dir, path), 'utf8') };
}
