import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A throwaway repository root: what a test writes in it, and what a command left there. */
export class TempRoot {
  readonly path = mkdtempSync(join(tmpdir(), 'ci-tools-'));

  at(file: string): string {
    return join(this.path, file);
  }

  write(files: Record<string, string>): void {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(this.at(file)), { recursive: true });
      writeFileSync(this.at(file), text);
    }
  }

  read(file: string): string {
    return readFileSync(this.at(file), 'utf8');
  }

  empty(): void {
    rmSync(this.path, { recursive: true, force: true });
    mkdirSync(this.path);
  }
}
