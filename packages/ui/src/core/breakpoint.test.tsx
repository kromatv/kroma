import { act } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Platform, type StyleProp, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import {
  createTheme,
  declaredBreakpoints,
  KROMA,
  splitShorthand,
  styles as kitStyles,
  sv as kitSv,
} from '#ui/core';
import { BREAKPOINTS, breakpoint, CANVAS } from '#ui/core/tokens';
import { createStyleTestHost } from '#ui/testing-style';
import { createBreakpointRuntime } from './breakpoint';
import { stepsReached } from './breakpoint-cascade';
import type { BoxStyleProps, TextLayoutProps } from './shorthands';

const stillRow = kitStyles({ row: { gap: 6 } });
const fluidRow = kitStyles({ row: { gap: 6, '@md': { gap: 12 } } });
const stillChip = kitSv({ base: { gap: 6 } });
const fluidChip = kitSv({ base: { gap: 6, '@md': { gap: 12 } } });

const drawn = vi.fn();

function Still() {
  drawn();
  return <Box style={[stillRow.row, stillChip().root]} />;
}

const Fluid = () => <Box style={fluidRow.row} />;

const FluidChip = () => <Box style={fluidChip().root} />;

const styleHost = createStyleTestHost();
const { render, boxStyle, currentBreakpoint, pinDesignWidth, setTheme, styles, sv } = styleHost;

afterEach(() => {
  pinDesignWidth();
  setTheme(KROMA);
});

const at = (width: number) => {
  pinDesignWidth(width);
  return width;
};

/** Props as a module built on an earlier kit hands them over. */
const perStep = (props: object): TextLayoutProps & BoxStyleProps => props;

const flat = (s: StyleProp<ViewStyle & TextStyle>) => StyleSheet.flatten(s);

const css = (el: Element) => getComputedStyle(el);

const box = (container: HTMLElement) => container.firstElementChild as HTMLElement;

describe('the breakpoint a width lands on', () => {
  it('names one step per surface, ascending from a phone to the stage', () => {
    at(0);
    expect(currentBreakpoint()).toBe('base');
    at(599);
    expect(currentBreakpoint()).toBe('base');
    at(breakpoint.md);
    expect(currentBreakpoint()).toBe('md');
    at(breakpoint.lg);
    expect(currentBreakpoint()).toBe('lg');
    at(breakpoint.tv);
    expect(currentBreakpoint()).toBe('tv');
  });

  it('reads the stage canvas on a television, where the window is not the design', () => {
    Object.defineProperty(Platform, 'isTV', { value: true, configurable: true });
    try {
      pinDesignWidth();
      expect(currentBreakpoint()).toBe('tv');
      expect(breakpoint.tv).toBe(CANVAS.width);
      expect(BREAKPOINTS[createBreakpointRuntime().serverIndex()]).toBe('tv');
    } finally {
      Reflect.deleteProperty(Platform, 'isTV');
      pinDesignWidth();
    }
  });
});

const stamped = () => stepsReached(styleHost.runtime.breakpoints.index());

describe('the step a browser reads off the root', () => {
  it('carries every step reached, so `~=` matches the cascade from a step upwards', () => {
    at(0);
    expect(stamped()).toBe('base');
    at(breakpoint.md);
    expect(stamped()).toBe('base md');
    at(breakpoint.tv);
    expect(stamped()).toBe('base md lg tv');
  });

  it('follows the design width rather than the window, as every resolution does', () => {
    at(breakpoint.tv);
    at(320);
    expect(stamped()).toBe('base');
    expect(currentBreakpoint()).toBe('base');
  });
});

describe('the mobile-first cascade', () => {
  const paged = perStep({ px: { base: 16, md: 40, lg: 64 } });

  it('holds `base` until the next breakpoint the value names', () => {
    expect(boxStyle(paged, 0).paddingStart).toBe(16);
    expect(boxStyle(paged, 1).paddingStart).toBe(40);
    expect(boxStyle(paged, 2).paddingStart).toBe(64);
  });

  it('inherits a missing middle step from below, never from above', () => {
    const spaced = perStep({ gap: { base: 12, tv: 48 } });
    expect(boxStyle(spaced, 1).gap).toBe(12);
    expect(boxStyle(spaced, 2).gap).toBe(12);
    expect(boxStyle(spaced, 3).gap).toBe(48);
  });

  it('drops a value whose narrowest step is not reached yet', () => {
    expect(boxStyle(perStep({ mt: { md: 24 } }), 0).marginTop).toBeUndefined();
    expect(boxStyle(perStep({ mt: { md: 24 } }), 1).marginTop).toBe(24);
  });

  it('expands and flags per breakpoint, like any other value', () => {
    expect(boxStyle(perStep({ p: { base: 4, lg: 8 } }), 2).paddingTop).toBe(8);
    expect(boxStyle(perStep({ row: { base: false, md: true } }), 0).flexDirection).toBeUndefined();
    expect(boxStyle(perStep({ row: { base: false, md: true } }), 1).flexDirection).toBe('row');
  });

  it('leaves an object that names no breakpoint alone', () => {
    const opaque = { __brand: 'an Animated node' };
    expect(boxStyle(perStep({ w: opaque }), 3).width).toBe(opaque);
  });
});

describe('a token inside a breakpoint object', () => {
  it('resolves exactly as the flat form does', () => {
    const asked = boxStyle({ bg: 'surface2', radius: 'lg' }, 0);
    const fluid = boxStyle(
      perStep({ bg: { base: 'surface1', lg: 'surface2' }, radius: { base: 'lg' } }),
      2,
    );
    expect(fluid.backgroundColor).toBe(asked.backgroundColor);
    expect(fluid.borderRadius).toBe(asked.borderRadius);
  });

  it('follows a theme swap at every step', () => {
    const cornered = perStep({ radius: { base: 'sm', lg: 'lg' } });
    expect(boxStyle(cornered, 2).borderRadius).toBe('var(--radius-lg)');
    setTheme(createTheme({ radius: { lg: 18 } }));
    expect(boxStyle(cornered, 2).borderRadius).toBe(18);
    expect(boxStyle(cornered, 0).borderRadius).toBe('var(--radius-sm)');
  });

  it('clamps a circle stated per breakpoint against the side stated with it', () => {
    const disc = boxStyle(perStep({ radius: 'circle', w: { base: 40, lg: 80 } }), 2);
    expect(disc.borderRadius).toBe(40);
  });
});

describe('the zero-cost path', () => {
  it('reports no breakpoints for a flat declaration', () => {
    expect(splitShorthand({ px: 16, row: true }).breakpoints).toBe(0);
    expect(declaredBreakpoints({ px: 16, gap: 8 })).toBe(0);
    expect(declaredBreakpoints({ px: { base: 16 } })).toBe(0);
    expect(declaredBreakpoints({ px: { base: 16, tv: 40 } })).not.toBe(0);
    expect(splitShorthand({ px: { base: 16, md: 40 } }).breakpoints).not.toBe(0);
  });

  it('keeps a flat recipe on one compiled form across every crossing', () => {
    const chip = sv({
      base: { row: true, px: 12 },
      variants: { tone: { plain: {}, loud: { bg: 'accent' } } },
      defaults: { tone: 'plain' },
    });
    at(0);
    const first = chip({ tone: 'loud' });
    at(breakpoint.tv);
    expect(chip({ tone: 'loud' })).toBe(first);
  });

  it('recompiles a responsive recipe once per step it names, and only there', () => {
    const rail = sv({ base: { px: 16, '@lg': { px: 64 } } });
    at(0);
    const narrow = rail().root;
    at(breakpoint.md);
    expect(rail().root).toBe(narrow);
    at(breakpoint.lg);
    const wide = rail().root;
    expect(wide).not.toBe(narrow);
    expect(flat(wide).paddingStart).toBe(64);
    at(breakpoint.tv);
    expect(rail().root).toBe(wide);
  });

  it('keeps a flat `styles()` set on one resolution across every crossing', () => {
    const plain = styles({ row: { row: true, gap: 6 } });
    at(0);
    const first = plain.row;
    at(breakpoint.lg);
    expect(plain.row).toBe(first);
  });

  it('re-resolves a responsive `styles()` set at the step it names', () => {
    const fluid = styles({ page: { px: 20, '@lg': { px: 56 } } });
    at(0);
    expect(flat(fluid.page).paddingStart).toBe(20);
    at(breakpoint.lg);
    expect(flat(fluid.page).paddingStart).toBe(56);
  });
});

describe('<Box> and <Text> follow the width', () => {
  it('paints the step the surface is on', () => {
    at(0);
    const { container } = render(<Box {...perStep({ px: { base: 16, md: 40 } })} />);
    expect(css(box(container)).paddingLeft).toBe('16px');
  });

  it('repaints when the surface crosses a breakpoint it names', () => {
    at(0);
    const { container } = render(<Box {...perStep({ px: { base: 16, md: 40 } })} />);
    act(() => {
      at(breakpoint.md);
    });
    expect(css(box(container)).paddingLeft).toBe('40px');
  });

  it('leaves a flat box alone when the surface crosses', () => {
    at(0);
    const { container } = render(<Box px={16} />);
    act(() => {
      at(breakpoint.tv);
    });
    expect(css(box(container)).paddingLeft).toBe('16px');
  });

  it('keeps a flat box on one cached style however many steps it lived through', () => {
    at(0);
    const narrow = render(<Box px={16} />);
    const before = box(narrow.container).className;
    at(breakpoint.tv);
    const wide = render(<Box px={16} />);
    expect(box(wide.container).className).toBe(before);
  });

  it('lays a string out per breakpoint too', () => {
    at(breakpoint.lg);
    const { container } = render(<Text {...perStep({ maxW: { base: 320, lg: 640 } })}>hello</Text>);
    expect(css(box(container)).maxWidth).toBe('640px');
  });
});

function across(element: ReactElement) {
  at(0);
  const { container } = render(element);
  act(() => {
    at(breakpoint.tv);
  });
  return css(box(container));
}

describe('what a crossing draws again', () => {
  it('leaves alone a component whose set and recipe name no breakpoint', () => {
    across(<Still />);

    expect(drawn).toHaveBeenCalledOnce();
  });

  it('draws a string, a set and a recipe that name one', () => {
    expect(across(<Text {...perStep({ maxW: { base: 320, md: 640 } })}>hello</Text>).maxWidth).toBe(
      '640px',
    );
    expect(across(<Fluid />).gap).toBe('12px');
    expect(across(<FluidChip />).gap).toBe('12px');
  });
});

describe('the type surface', () => {
  it('takes one value per prop, and the right one', () => {
    // @ts-expect-error a prop takes one value; a screen size is a block of styles()
    expect(boxStyle({ px: { base: 16, md: 40 } }, 0).paddingStart).toBe(16);
    // @ts-expect-error a padding is not a boolean
    expect(boxStyle({ px: true }, 0).paddingStart).toBe(true);
  });
});
