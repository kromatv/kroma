import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ART = fileURLToPath(new URL('../art', import.meta.url));

export function artOf(icon: string, file: string): string {
  return join(ART, icon, file);
}

/** Puts a file or a folder of the art where a native project reads it. */
export function place(from: string, to: string): void {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
}
