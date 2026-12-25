import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const LIMIT = 500;

/** The screen a store text speaks to: the phone and the tablet, or the television. */
export type StoreScreen = 'phone' | 'tv';

/** What a store says is new, in one language as both stores spell it. */
export interface StoreNote {
  locale: string;
  text: string;
}

function readNote(file: string): string {
  const text = existsSync(file) ? readFileSync(file, 'utf8').trim() : '';
  if (text.length === 0 || text.length > LIMIT) {
    throw new Error(`${file} has ${text.length} characters, the stores take 1 to ${LIMIT}`);
  }
  return text;
}

/** The "what's new" of `version` for one screen, from `releases/<version>/store/<locale>`. */
export function storeNotes(root: string, version: string, screen: StoreScreen): StoreNote[] {
  const dir = join(root, 'releases', version, 'store');
  if (!existsSync(dir)) {
    throw new Error(`releases/${version}/store holds no text for the public stores`);
  }
  return readdirSync(dir)
    .sort((a, b) => a.localeCompare(b, 'en'))
    .map((locale) => ({ locale, text: readNote(join(dir, locale, `${screen}.txt`)) }));
}
