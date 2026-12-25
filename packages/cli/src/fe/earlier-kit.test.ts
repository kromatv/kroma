import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import { runnerImport } from 'vite';
import { describe, expect, it } from 'vitest';
import { kitForBlocks } from './earlier-kit';

const same = <T>(value: T): T => value;

const earlier = Object.freeze({
  Box: 'box',
  style: same,
  styles: same,
  sv: same,
  svFor: () => same,
});

describe('the kit a module is handed by a server that knows no block', () => {
  it('reads a screen size as one of the values of a style', () => {
    const kit = kitForBlocks(earlier);

    const set = kit.styles({
      card: { row: true, p: 12, '@md': { p: 16 }, '@tv': { p: 40, gap: 8 } },
    });

    expect(set).toEqual({
      card: { row: true, p: { base: 12, md: 16, tv: 40 }, gap: { base: undefined, tv: 8 } },
    });
  });

  it('reads a state under its earlier name, inside a screen size too', () => {
    const kit = kitForBlocks(earlier);

    const decl = kit.style({
      bg: 'surface1',
      ':hover': { bg: 'surface2' },
      '@lg': { ':hover': { bg: 'surface3' }, ':press': { opacity: 0.8 } },
    });

    expect(decl).toEqual({
      bg: 'surface1',
      _hover: { bg: { base: 'surface2', lg: 'surface3' } },
      _press: { opacity: { base: undefined, lg: 0.8 } },
    });
  });

  it('restates the side a wider padding covers', () => {
    const kit = kitForBlocks(earlier);

    const decl = kit.style({ px: 16, pt: 4, '@md': { p: 28, pt: 6 } });

    expect(decl).toEqual({
      px: { base: 16, md: 28 },
      pt: { base: 4, md: 6 },
      p: { base: undefined, md: 28 },
    });
  });

  it('leaves out a state of the control around, which it cannot follow', () => {
    const kit = kitForBlocks(earlier);

    expect(kit.style({ color: 'text', 'group:hover': { color: 'accent' } })).toEqual({
      color: 'text',
    });
  });

  it('reads the layers of a recipe, and keeps what is no declaration as it is', () => {
    const kit = kitForBlocks(earlier);
    const icon = { $$typeof: Symbol.for('react.element'), ':hover': true };
    const config = {
      slots: { root: { ':focus': { opacity: 1 } }, mark: { icon } },
      compound: [{ when: { on: true }, style: { root: { '@md': { h: 40 } } } }],
    };
    const read = {
      slots: { root: { _focus: { opacity: 1 } }, mark: { icon } },
      compound: [{ when: { on: true }, style: { root: { h: { base: undefined, md: 40 } } } }],
    };

    expect(kit.sv(config)).toEqual(read);
    expect(kit.svFor()(config)).toEqual(read);
  });

  it('is that kit for everything else', () => {
    expect(kitForBlocks(earlier).Box).toBe('box');
  });
});

describe('the kit a module is handed by a server that knows the blocks', () => {
  it('is the kit itself', () => {
    const kit = { ...earlier, style: () => ({}) };

    expect(kitForBlocks(kit)).toBe(kit);
  });
});

describe('the source a bundle carries', () => {
  it('stands on its own', async () => {
    const file = fileURLToPath(new URL('./earlier-kit.ts', import.meta.url));

    const { module } = await runnerImport<typeof import('./earlier-kit')>(file, {
      configFile: false,
    });
    const alone: typeof kitForBlocks = runInThisContext(
      `(() => { ${module.KIT_FOR_BLOCKS_SOURCE}\nreturn ${module.KIT_FOR_BLOCKS}; })()`,
    );

    expect(alone(earlier).style({ p: 12, '@md': { ':hover': { p: 16 } } })).toEqual({
      p: 12,
      _hover: { p: { base: undefined, md: 16 } },
    });
  });
});
