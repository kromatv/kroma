import { describe, expectTypeOf, it } from 'vitest';
import { sv } from '#ui/core/recipe';
import { styles } from '#ui/core/styles';
import type { AnyStyle, VariantProps } from '#ui/core/types';

describe('a set of styles', () => {
  it('is read by the names it declares', () => {
    const s = styles({ row: { row: true, gap: 6 }, title: { fontSize: { base: 20, md: 24 } } });

    expectTypeOf(s).toEqualTypeOf<{ readonly row: AnyStyle; readonly title: AnyStyle }>();
  });

  it('names the key, the breakpoint or the value it does not know, and stays readable', () => {
    const mistaken = [
      // @ts-expect-error `gpa` is not a style
      styles({ row: { row: true, gpa: 6 } }),
      // @ts-expect-error `mdd` is not a breakpoint
      styles({ row: { gap: { base: 6, mdd: 8 } } }),
      // @ts-expect-error a value per breakpoint starts at `base`
      styles({ row: { gap: { md: 8 } } }),
      // @ts-expect-error `surfce1` is not a colour
      styles({ row: { bg: 'surfce1' } }),
    ];

    expectTypeOf(mistaken).items.toHaveProperty('row');
  });

  it('leaves the interaction states to a recipe', () => {
    const mistaken = [
      // @ts-expect-error a set of styles has no hover
      styles({ row: { bg: { base: 'accent', hover: 'accentHover' } } }),
      // @ts-expect-error a set of styles has no hover
      styles({ row: { _hover: { bg: 'accent' } } }),
    ];

    expectTypeOf(mistaken).items.toHaveProperty('row');
  });
});

describe('a recipe', () => {
  it('takes the names of its options from the config', () => {
    const button = sv({
      base: { px: { base: 8, md: 12, hover: 10 }, _press: { opacity: 0.8 } },
      variants: { size: { sm: { h: 32 }, lg: { h: 48 } }, active: { true: { bg: 'accent' } } },
      compound: [{ when: { size: 'sm', active: true }, style: { gap: 4 } }],
      defaults: { size: 'sm' },
    });

    expectTypeOf<VariantProps<typeof button>>().toEqualTypeOf<{
      size?: 'sm' | 'lg';
      active?: boolean | 'true' | 'false';
    }>();
    expectTypeOf(button).returns.toEqualTypeOf<{ readonly root: Readonly<AnyStyle> }>();
  });

  it('paints the slots it names', () => {
    const row = sv({ slots: { root: { row: true }, label: { fontSize: 13 } } });

    expectTypeOf(row().label).toEqualTypeOf<Readonly<AnyStyle>>();
  });

  it('names the key, the state, the slot or the option it does not know, and stays callable', () => {
    const mistaken = [
      // @ts-expect-error `gpa` is not a style
      sv({ base: { gpa: 6 } }),
      // @ts-expect-error `_hvr` is not a state
      sv({ base: { _hvr: { bg: 'accent' } } }),
      // @ts-expect-error `hver` is not a state
      sv({ base: { bg: { base: 'accent', hver: 'accentHover' } } }),
      // @ts-expect-error `hh` is not a style
      sv({ base: {}, variants: { size: { sm: { hh: 32 } } } }),
      // @ts-expect-error `rot` is not a slot
      sv({ slots: { root: {} }, variants: { size: { sm: { rot: { h: 32 } } } } }),
      // @ts-expect-error `xs` is not a size
      sv({ base: {}, variants: { size: { sm: { h: 32 } } }, defaults: { size: 'xs' } }),
    ];

    expectTypeOf(mistaken).items.returns.toHaveProperty('root');
  });
});
