import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const TABLER_IMPORT = "import type * as Tabler from '@tabler/icons-react-native';\n";
const DERIVED = 'type IconExport = IconExportOf<typeof Tabler, typeof KIT_GLYPHS>;';

const GLYPH_SOURCE = [
  "import type { ComponentType } from 'react';",
  'export declare const FALLBACK: ComponentType<Record<string, unknown>>;',
  'export declare const EXPORTS: Readonly<Record<string, unknown>>;',
  '',
].join('\n');

/** Every icon the Tabler set exports, read off its typings: the kit's
 *  `IconName` union is derived from them, and the package is not one a module
 *  installs. */
function tablerIconNames(uiDir: string): string[] {
  const manifest = createRequire(join(uiDir, 'package.json')).resolve(
    '@tabler/icons-react-native/package.json',
  );
  const typings = readFileSync(
    join(manifest, '..', 'dist', 'tabler-icons-react-native.d.ts'),
    'utf8',
  );
  const names = [...typings.matchAll(/ as (Icon[A-Za-z0-9]+)\b/g)].map((m) => m[1] ?? '');
  if (names.length < 1000) {
    throw new Error(`Tabler typings list ${names.length} icons; expected thousands`);
  }
  return [...new Set(names)].sort((a, b) => (a < b ? -1 : 1));
}

/**
 * The kit derives `IconName` from `keyof typeof Tabler` and its own marks. A
 * module never installs the icon set (the host draws the icons), so the
 * emitted declarations get Tabler's names spelled out instead, and the two
 * files that reached the package stop reaching it.
 */
export function inlineIconNames(uiDir: string, typesDir: string): void {
  const icons = join(typesDir, 'src', 'lib', 'icons');
  const glyphs = join(icons, 'glyphs.d.ts');
  const text = readFileSync(glyphs, 'utf8');
  if (!text.includes(TABLER_IMPORT) || !text.includes(DERIVED)) {
    throw new Error(`${glyphs}: the icon-name derivation moved; update inlineIconNames`);
  }
  const union = tablerIconNames(uiDir)
    .map((name) => `'${name}'`)
    .join(' | ');
  writeFileSync(
    glyphs,
    text
      .replace(TABLER_IMPORT, '')
      .replace(DERIVED, `type IconExport = ${union} | keyof typeof KIT_GLYPHS;`),
  );
  writeFileSync(join(icons, 'glyph-source.d.ts'), GLYPH_SOURCE);
}
