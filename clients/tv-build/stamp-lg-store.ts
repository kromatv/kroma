import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { productVersion } from '../build-info/index.js';
import { packageVersion, stampAppinfo } from './stamp-version';

/**
 * The number the LG Content Store gets for a KROMA version: the same one with
 * the first digit raised by one, so 1.0.0 is 2.0.0 there. LG received a 1.1.35
 * that was never published and takes only a higher number after it. The app
 * still shows KROMA's own version, which it reads from its build. `null` for a
 * version no store takes.
 */
export function lgStoreVersion(version: string): string | null {
  const [major, ...rest] = packageVersion(version)?.split('.') ?? [];
  return packageVersion([Number(major) + 1, ...rest].join('.'));
}

if (import.meta.main) {
  const shell = process.cwd();
  const product = productVersion(join(shell, '..', '..')) ?? 'dev';
  const version = lgStoreVersion(product);
  if (!version) {
    console.error(`[stamp-lg-store] "${product}" makes no version LG takes`);
    process.exit(1);
  }

  const path = join(shell, 'dist', 'appinfo.json');
  writeFileSync(path, stampAppinfo(readFileSync(path, 'utf8'), version));
  console.log(`[stamp-lg-store] appinfo.json of KROMA ${product} → ${version}`);
}
