import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stampAppinfo } from './stamp-version';

/**
 * The id KROMA has on the LG Content Store. Not the one of the `.ipk` people
 * install themselves, `tv.kroma.webos`: LG received a 1.1.35 under that id and
 * refuses 1.0.0 after it.
 */
export const LG_STORE_ID = 'tv.kroma.app';

if (import.meta.main) {
  const path = join(process.cwd(), 'dist', 'appinfo.json');
  writeFileSync(path, stampAppinfo(readFileSync(path, 'utf8'), { id: LG_STORE_ID }));
  console.log(`[stamp-lg-store] appinfo.json → ${LG_STORE_ID}`);
}
