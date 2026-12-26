import { expect, it } from 'vitest';
import { namedGlyphs } from './named-glyphs';

type Glyphs = { EXPORTS: Record<string, unknown[]>; FALLBACK: unknown[] };

async function evaluated(names: readonly string[]): Promise<Glyphs> {
  const code = namedGlyphs(names).replace(/^import .*$/m, 'const icon = (...given) => given;');
  return await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(code)}`);
}

it('knows every icon by the class Tabler gives it, and draws none', async () => {
  const { EXPORTS, FALLBACK } = await evaluated([
    'IconArrowUp',
    'IconVolume2',
    'IconHelpCircle',
    'IconProps',
    'createReactComponent',
  ]);

  expect(EXPORTS).toEqual({
    IconArrowUp: ['outline', 'arrow-up', 'ArrowUp', []],
    IconVolume2: ['outline', 'volume-2', 'Volume2', []],
    IconHelpCircle: ['outline', 'help-circle', 'HelpCircle', []],
  });
  expect(FALLBACK).toBe(EXPORTS.IconHelpCircle);
});
