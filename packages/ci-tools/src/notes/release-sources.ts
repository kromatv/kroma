import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { newestWritten } from '../release/release-folder';
import { root } from '../root';
import { byCodeUnit } from '../sort';

const CATALOGS = 'packages/core/src/locales';

/** A file of the repository, as text. */
export const readSource = (path: string) => readFileSync(join(root, path), 'utf8');

/** Every message catalog of `lang`, so a note names things the way the interface does. */
export function catalogs(lang: string) {
  const dir = join(CATALOGS, lang);
  return readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.json'))
    .sort(byCodeUnit)
    .map((file) => ({ lang, file, text: readSource(join(dir, file)) }));
}

/** The newest notes a person wrote, in both languages, or none. */
export function previousNotes() {
  const written = newestWritten();
  if (!written) {
    return [];
  }
  return ['en', 'fr'].map((lang) => ({ lang, text: readSource(`releases/${written}/${lang}.md`) }));
}
