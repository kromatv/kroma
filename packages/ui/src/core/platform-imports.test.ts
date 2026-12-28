import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOTS = ['packages', 'apps', 'clients'].map((r) =>
  resolve(fileURLToPath(new URL('../../../..', import.meta.url)), r),
);

const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.vite', '.tanstack']);

const SOURCE = /\.(ts|tsx)$/;

const PLATFORM_TWIN = /\.(?:ios|android|native|web)\.(tsx?)$/;

const RELATIVE_IMPORT = /from\s+['"](\.[^'"]*\.(?:ts|tsx))['"]/g;

function walk(dir: string, out: string[]): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (SKIP.has(name)) {
      continue;
    }
    const full = join(dir, name);
    let directory: boolean;
    try {
      directory = statSync(full).isDirectory();
    } catch {
      continue;
    }
    if (directory) {
      walk(full, out);
    } else if (SOURCE.test(name)) {
      out.push(full);
    }
  }
}

// Vite and Metro read `resolve.extensions` only for an extensionless specifier,
// so `./thing.ts` resolves straight past `./thing.web.ts`, and silently.
describe('platform files', () => {
  // A synchronous walk + read of every source file in three workspace roots,
  // which outlasts the default budget whenever the rest of the suite is
  // competing for the same disk.
  it('are never reached through an explicit extension', { timeout: 60_000 }, () => {
    const files: string[] = [];
    for (const root of ROOTS) {
      walk(root, files);
    }

    const offenders: string[] = [];
    for (const file of files) {
      let source: string;
      try {
        source = readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      for (const [, specifier] of source.matchAll(RELATIVE_IMPORT)) {
        if (!specifier) {
          continue;
        }
        const target = resolve(dirname(file), specifier);
        const web = target.replace(/\.(ts|tsx)$/, (_, ext) => `.web.${ext}`);
        if (existsSync(web)) {
          offenders.push(`${file} imports ${specifier} (shadowed by ${web})`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  // Metro tries every platform of `.ts` before any of `.tsx`, so `thing.ts` hides
  // `thing.ios.tsx` from an iPhone, and silently.
  it('have the extension of the file they stand in for', { timeout: 60_000 }, () => {
    const files: string[] = [];
    for (const root of ROOTS) {
      walk(root, files);
    }

    const hidden = files.filter((file) => {
      const [, extension] = PLATFORM_TWIN.exec(file) ?? [];
      const other = extension === 'tsx' ? '.ts' : '.tsx';
      return extension !== undefined && existsSync(file.replace(PLATFORM_TWIN, other));
    });

    expect(hidden).toEqual([]);
  });
});
