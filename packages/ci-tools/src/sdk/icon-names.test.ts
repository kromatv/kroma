import { afterEach, describe, expect, it } from 'vitest';
import { TempRoot } from '../temp-root.fixture';
import { inlineIconNames } from './icon-names';

const repo = new TempRoot();

const TYPINGS = 'ui/node_modules/@tabler/icons-react-native';
const GLYPHS = 'types/src/lib/icons/glyphs.d.ts';
const DERIVATION = [
  "import type * as Tabler from '@tabler/icons-react-native';",
  'type IconExport = IconExportOf<typeof Tabler, typeof KIT_GLYPHS>;',
  'export type IconName = IconExport;',
  '',
].join('\n');

const exportsOf = (names: string[]) =>
  names.map((name) => `export { default as ${name} } from './${name}';`).join('\n');

const thousand = Array.from({ length: 1000 }, (_, i) => `IconN${1999 - i}`);

function kit(names: string[], glyphs = DERIVATION): void {
  repo.write({
    'ui/package.json': '{}',
    [`${TYPINGS}/package.json`]: '{"name":"@tabler/icons-react-native"}',
    [`${TYPINGS}/dist/tabler-icons-react-native.d.ts`]: exportsOf(names),
    [GLYPHS]: glyphs,
  });
}

afterEach(() => repo.empty());

describe('inlineIconNames', () => {
  it('spells every icon out once, in order, in place of the package that named them', () => {
    kit([...thousand.slice(2), 'IconAb', 'IconAb']);

    inlineIconNames(repo.at('ui'), repo.at('types'));

    const glyphs = repo.read(GLYPHS);
    expect(glyphs).toMatch(/^type IconExport = 'IconAb' \| 'IconN1000' \| 'IconN1001' \| /);
    expect(glyphs).toContain("'IconN1997' | keyof typeof KIT_GLYPHS;\nexport type IconName");
    expect(glyphs).not.toContain('abler');
    expect(glyphs.match(/'IconAb'/g)).toHaveLength(1);
    expect(repo.read('types/src/lib/icons/glyph-source.d.ts')).toBe(
      [
        "import type { ComponentType } from 'react';",
        'export declare const FALLBACK: ComponentType<Record<string, unknown>>;',
        'export declare const EXPORTS: Readonly<Record<string, unknown>>;',
        '',
      ].join('\n'),
    );
  });

  it('refuses typings that name too few icons to be the whole set', () => {
    kit(thousand.slice(1));

    expect(() => inlineIconNames(repo.at('ui'), repo.at('types'))).toThrow(
      'Tabler typings list 999 icons; expected thousands',
    );
  });

  it.each([
    ['the import', DERIVATION.split('\n').slice(1).join('\n')],
    ['the derived type', DERIVATION.replace('IconExportOf', 'Other')],
  ])('refuses a kit that moved %s', (_what, glyphs) => {
    kit(thousand, glyphs);

    expect(() => inlineIconNames(repo.at('ui'), repo.at('types'))).toThrow(
      'the icon-name derivation moved; update inlineIconNames',
    );
  });
});
