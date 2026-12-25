import { describe, expect, it } from 'vitest';
import { normalize, split } from './normalize';
import { stabilise } from './stabilise';

describe('normalize', () => {
  it('expands shorthands into React Native longhands', () => {
    expect(normalize({ row: true, center: true, px: 18, radius: 'pill' }, 0)).toEqual({
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingStart: 18,
      paddingEnd: 18,
      borderRadius: 'var(--radius-pill)',
    });
  });

  it('lines digits up, and leaves them alone when told not to', () => {
    expect(normalize({ tabular: true }, 0)).toEqual({ fontVariant: ['tabular-nums'] });
    expect(normalize({ tabular: false }, 0)).toEqual({});
  });

  it('expands an edge shorthand into all four sides, so a later layer can beat it', () => {
    expect(normalize({ p: 12 }, 0)).toEqual({
      paddingTop: 12,
      paddingEnd: 12,
      paddingBottom: 12,
      paddingStart: 12,
    });
  });

  it('lets the most specific edge win within one layer', () => {
    expect(normalize({ p: 20, pt: 4 }, 0)).toMatchObject({ paddingTop: 4, paddingBottom: 20 });
  });

  it('passes a key it does not own straight through', () => {
    expect(normalize({ fontSize: 15, letterSpacing: 0.2 }, 0)).toEqual({
      fontSize: 15,
      letterSpacing: 0.2,
    });
  });

  it('resolves colours behind a shorthand', () => {
    expect(normalize({ bg: 'accent' }, 0)).toEqual({ backgroundColor: 'var(--kroma-accent)' });
    expect(normalize({ bg: 'white/12' }, 0)).toEqual({
      backgroundColor: 'rgba(255, 255, 255, 0.12)',
    });
  });

  it('resolves colours behind a longhand, which is what a props slot writes', () => {
    expect(normalize({ color: 'accent' }, 0)).toEqual({ color: 'var(--kroma-accent)' });
    expect(normalize({ color: 'white/50' }, 0)).toEqual({ color: 'rgba(255, 255, 255, 0.5)' });
    expect(normalize({ shadowColor: 'bg' }, 0)).toEqual({ shadowColor: 'var(--kroma-bg)' });
  });

  it('leaves a non-string colour value alone', () => {
    expect(normalize({ color: undefined }, 0)).toEqual({ color: undefined });
  });

  it('lets a longhand beat the shorthand it stands for, within one layer', () => {
    expect(normalize({ bg: 'accent', backgroundColor: '#123456' }, 0)).toEqual({
      backgroundColor: '#123456',
    });
  });

  it('returns an empty object for an empty layer', () => {
    expect(normalize({}, 0)).toEqual({});
  });
});

describe('split', () => {
  it('is undefined for a missing declaration', () => {
    expect(split(undefined, 0)).toBeUndefined();
  });

  it('separates the rest value from the per-state layers', () => {
    const s = split({ bg: 'accent', _hover: { bg: 'accentHover' } }, 0);
    expect(s?.rest).toEqual({ backgroundColor: 'var(--kroma-accent)' });
    expect(s?.states.hover).toEqual({ backgroundColor: 'var(--kroma-accent-hover)' });
  });

  it('normalises the state layers too', () => {
    expect(split({ _press: { px: 4 } }, 0)?.states.press).toEqual({
      paddingStart: 4,
      paddingEnd: 4,
    });
  });

  it('reports which states it declared, so the compiler can mask the rest', () => {
    expect(split({ bg: 'accent' }, 0)?.declared).toEqual([]);
    expect(split({ _hover: {}, _disabled: {} }, 0)?.declared).toEqual(['hover', 'disabled']);
  });

  it('rejects an unknown state rather than emitting it as a style key', () => {
    expect(() => split({ _active: { bg: 'accent' } }, 0)).toThrow(
      "'_active' is not a condition a style knows",
    );
  });

  it('names the states it does accept, so the error is actionable', () => {
    expect(() => split({ ':pressed': {} }, 0)).toThrow("A state is ':hover', ':focus', ':press'");
  });
});

describe('stabilise', () => {
  it('sorts keys so the same styles always serialise identically', () => {
    const a = stabilise({ zIndex: 1, backgroundColor: 'red', opacity: 0.5 });
    const b = stabilise({ opacity: 0.5, zIndex: 1, backgroundColor: 'red' });
    expect(Object.keys(a)).toEqual(Object.keys(b));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('freezes the result, so a caller cannot poison a cached combination', () => {
    expect(Object.isFrozen(stabilise({ opacity: 1 }))).toBe(true);
  });

  it('preserves values, including undefined ones', () => {
    expect(stabilise({ a: 1, b: undefined })).toEqual({ a: 1, b: undefined });
  });
});

describe('stabilise ordering', () => {
  it("puts React Native's own shorthands before the longhands they lose to", () => {
    // RN resolves `{ paddingVertical, paddingTop }` by declaration order, so a
    // plain alphabetical sort would hand the win to the less specific key.
    const keys = Object.keys(stabilise({ paddingTop: 4, paddingVertical: 20, zIndex: 1 }));
    expect(keys.indexOf('paddingVertical')).toBeLessThan(keys.indexOf('paddingTop'));
  });

  it('still orders the rest alphabetically, so the output stays stable', () => {
    expect(Object.keys(stabilise({ zIndex: 1, opacity: 0.5, borderRadius: 4 }))).toEqual([
      'borderRadius',
      'opacity',
      'zIndex',
    ]);
  });
});

describe('a static layer', () => {
  it('is its own canonical form, its states read off the mark', async () => {
    const { markStatic } = await import('./atomic/static-style');
    const hover = { opacity: 1 };
    markStatic(hover);
    const layer = { opacity: 0.5 };
    markStatic(layer, { hover });

    expect(normalize(layer as never, 0)).toBe(layer);
    expect(split(layer as never, 0)).toEqual({
      rest: layer,
      states: { hover },
      declared: ['hover'],
      breakpoints: 0,
    });
  });
});

describe('split', () => {
  it("reads a value stated per state into that state's layer, base into the rest", () => {
    const out = split(
      {
        bg: { base: 'accent', hover: 'accentHover', press: 'accentPress' },
        opacity: { press: 0.8 },
        px: 12,
      },
      0,
    );

    expect(out?.rest).toEqual({
      backgroundColor: 'var(--kroma-accent)',
      paddingStart: 12,
      paddingEnd: 12,
    });
    expect(out?.declared).toEqual(['hover', 'press']);
    expect(out?.states.hover).toEqual({ backgroundColor: 'var(--kroma-accent-hover)' });
    expect(out?.states.press).toEqual({
      backgroundColor: 'var(--kroma-accent-press)',
      opacity: 0.8,
    });
  });

  it('merges a stated value under the state layer written beside it', () => {
    const out = split(
      { bg: { base: 'accent', hover: 'accentHover' }, _hover: { bg: 'danger' } },
      0,
    );

    expect(out?.states.hover).toEqual({ backgroundColor: 'var(--kroma-danger)' });
  });

  it('keeps a value stated per breakpoint as one', () => {
    const out = split({ px: { base: 8, md: 12 } }, 0);

    expect(out?.rest).toEqual({ paddingStart: 8, paddingEnd: 8 });
    expect(out?.declared).toEqual([]);
  });

  it('reads any property per breakpoint, not only the short names', () => {
    const decl = {
      fontSize: { base: 20, md: 24 },
      text: { base: 'body', lg: 'title' },
      color: { base: 'text', md: 'accent' },
    };

    expect(normalize(decl, 0)).toMatchObject({ fontSize: 20, color: 'var(--kroma-text)' });
    expect(normalize(decl, 1)).toMatchObject({ fontSize: 24, color: 'var(--kroma-accent)' });
    expect(normalize(decl, 2).fontWeight).toBe(normalize({ text: 'title' }, 2).fontWeight);
  });

  it('reads one value stated per breakpoint and per state', () => {
    const decl = { px: { base: 8, md: 12, hover: 10 } };

    expect(split(decl, 0)?.rest).toEqual({ paddingStart: 8, paddingEnd: 8 });
    expect(split(decl, 1)?.rest).toEqual({ paddingStart: 12, paddingEnd: 12 });
    expect(split(decl, 1)?.states.hover).toEqual({ paddingStart: 10, paddingEnd: 10 });
    expect(split(decl, 1)?.breakpoints).not.toBe(0);
  });

  it('takes back what a flag turned on where a wider block turns it off', () => {
    const decl = { row: true, center: true, '@md': { row: false }, '@tv': { center: false } };

    expect(split(decl, 0).rest).toMatchObject({ flexDirection: 'row' });
    expect(split(decl, 1).rest).toEqual({ alignItems: 'center', justifyContent: 'center' });
    expect(split(decl, 3).rest).toEqual({});
  });

  it('leaves alone what another key stated where a flag is turned off', () => {
    const decl = { center: true, align: 'flex-end', '@md': { center: false } };

    expect(split(decl, 1).rest).toEqual({ alignItems: 'flex-end' });
  });
});
