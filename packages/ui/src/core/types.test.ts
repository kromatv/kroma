import { describe, expectTypeOf, it } from 'vitest';
import { sv } from '#ui/core/recipe';
import { styles } from '#ui/core/styles';
import type { Step } from '#ui/core/breakpoint-cascade';
import type { GroupState } from '#ui/core/conditions';
import type { SvStateName } from '#ui/core/states';
import type { AnyStyle, GroupStates, OwnStates, Screens, VariantProps } from '#ui/core/types';

describe('a set of styles', () => {
  it('is read by the names it declares', () => {
    const s = styles({
      row: { row: true, gap: 6 },
      title: { fontSize: 20, '@md': { fontSize: 24 } },
    });

    expectTypeOf(s).toEqualTypeOf<{ readonly row: AnyStyle; readonly title: AnyStyle }>();
  });

  it('names the key or the value it does not know, and stays readable', () => {
    const mistaken = [
      // @ts-expect-error `gpa` is not a style
      styles({ row: { row: true, gpa: 6 } }),
      // @ts-expect-error a style takes one value, a screen size is a block
      styles({ row: { gap: { base: 6, md: 8 } } }),
      // @ts-expect-error `surfce1` is not a colour
      styles({ row: { bg: 'surfce1' } }),
    ];

    expectTypeOf(mistaken).items.toHaveProperty('row');
  });
});

describe('a condition of a style', () => {
  it('takes a block of styles, a state inside a screen size', () => {
    const s = styles({
      card: {
        p: 12,
        bg: 'surface1',
        '@md': { p: 16, ':hover': { bg: 'surface3' } },
        ':hover': { bg: 'surface2' },
        ':disabled': { opacity: 0.4 },
      },
      title: { color: 'text', 'group:hover': { color: 'accent' } },
    });
    const pill = sv({
      base: { ':press': { opacity: 0.8 }, '@tv': { h: 48 } },
      variants: { active: { true: { ':hover': { bg: 'accentHover' } } } },
    });

    expectTypeOf(s).toEqualTypeOf<{ readonly card: AnyStyle; readonly title: AnyStyle }>();
    expectTypeOf(pill).returns.toEqualTypeOf<{ readonly root: Readonly<AnyStyle> }>();
  });

  it('names the one it does not know, and what is wrong inside a block', () => {
    const mistaken = [
      // @ts-expect-error `:hovered` is not a state
      styles({ row: { ':hovered': { bg: 'accent' } } }),
      // @ts-expect-error `@xl` is not a screen size
      styles({ row: { '@xl': { p: 4 } } }),
      // @ts-expect-error `gpa` is not a style
      styles({ row: { ':hover': { gpa: 4 } } }),
      // @ts-expect-error `accnt` is not a colour
      styles({ row: { '@md': { ':hover': { bg: 'accnt' } } } }),
      // @ts-expect-error `_hover` is `:hover`
      styles({ row: { _hover: { bg: 'accent' } } }),
      // @ts-expect-error a screen size goes around a state
      styles({ row: { ':hover': { '@md': { p: 4 } } } }),
      // @ts-expect-error a recipe already paints from the control around
      sv({ base: { 'group:hover': { p: 4 } } }),
    ];

    expectTypeOf(mistaken).items.not.toBeNever();
  });

  it('covers every state and every breakpoint', () => {
    expectTypeOf<keyof OwnStates<object>>().toEqualTypeOf<`:${SvStateName}`>();
    expectTypeOf<keyof GroupStates<object>>().toEqualTypeOf<GroupState>();
    expectTypeOf<keyof Screens<object>>().toEqualTypeOf<`@${Step}`>();
  });
});

describe('a recipe', () => {
  it('takes the names of its options from the config', () => {
    const button = sv({
      base: { px: 8, '@md': { px: 12 }, ':hover': { px: 10 }, ':press': { opacity: 0.8 } },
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
      // @ts-expect-error `:hver` is not a state
      sv({ base: { ':hver': { bg: 'accent' } } }),
      // @ts-expect-error a style takes one value, a state is a block
      sv({ base: { bg: { base: 'accent', hover: 'accentHover' } } }),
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
