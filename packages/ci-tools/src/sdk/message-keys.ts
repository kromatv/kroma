import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const MESSAGE_KEYS = join('src', 'locales', 'messages.d.ts');
const KEYS_REFERENCE = '/// <reference path="../locales/messages.d.ts" />\n';

/**
 * Carries the app's message keys into the staged `core` declarations. The
 * compiler emits no `.d.ts` it was handed and drops the reference to it, so a
 * module built against the SDK would otherwise see every key as `string`, and
 * `t('common.sav')` would compile. The file is copied and the reference put
 * back where the source has it.
 */
export function shipMessageKeys(from: string, typesDir: string): void {
  const source = join(from, MESSAGE_KEYS);
  if (!existsSync(source)) {
    throw new Error(`${source} is missing: run \`bun run i18n types\` before staging the SDK`);
  }
  const target = join(typesDir, MESSAGE_KEYS);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
  const entry = join(typesDir, 'src', 'i18n', 'i18n.d.ts');
  const text = readFileSync(entry, 'utf8');
  if (!text.includes(KEYS_REFERENCE.trim())) {
    writeFileSync(entry, `${KEYS_REFERENCE}${text}`);
  }
}
