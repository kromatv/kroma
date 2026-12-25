import { describe, expect, it } from 'vitest';
import { conditionOf } from './conditions';
import { split } from './normalize';
import { declaredBreakpoints } from './shorthand-resolve';

describe('a condition', () => {
  it.each([
    [':hover', { state: 'hover' }],
    ['group:press', { state: 'group:press' }],
    ['@md', { step: 1 }],
    ['@tv', { step: 3 }],
    ['hover', null],
    ['paddingTop', null],
  ])('%s reads as %o', (key, condition) => {
    expect(conditionOf(key)).toEqual(condition);
  });

  it.each([':hovered', '@xl', 'group:disabled', '_active'])(
    '%s is refused by name, with the ones a style knows',
    (key) => {
      expect(() => conditionOf(key)).toThrow(`'${key}' is not a condition a style knows`);
      expect(() => conditionOf(key)).toThrow("a screen size is '@md', '@lg', '@tv'");
    },
  );
});

describe('a style with conditions', () => {
  it('lays a screen size over what every width shares, whatever the order written', () => {
    const decl = { '@lg': { pt: 24 }, '@md': { p: 16, gap: 4 }, px: 12 };

    const at = [0, 1, 2, 3].map((index) => split(decl, index).rest);

    const md = { paddingTop: 16, paddingEnd: 16, paddingBottom: 16, paddingStart: 16, gap: 4 };
    expect(at).toEqual([
      { paddingStart: 12, paddingEnd: 12 },
      md,
      { ...md, paddingTop: 24 },
      { ...md, paddingTop: 24 },
    ]);
    expect(declaredBreakpoints(decl)).toBe(0b0110);
  });

  it('keeps each state apart, its own and the one of the control around', () => {
    const out = split(
      { opacity: 1, ':press': { opacity: 0.8 }, 'group:hover': { bg: 'accent' } },
      0,
    );

    expect(out.rest).toEqual({ opacity: 1 });
    expect(out.states).toEqual({
      'group:hover': { backgroundColor: 'var(--kroma-accent)' },
      press: { opacity: 0.8 },
    });
    expect(out.declared).toEqual(['group:hover', 'press']);
  });

  it('changes a state from a screen size up', () => {
    const decl = { ':hover': { opacity: 0.8, zIndex: 1 }, '@md': { ':hover': { opacity: 0.6 } } };

    expect(split(decl, 0).states.hover).toEqual({ opacity: 0.8, zIndex: 1 });
    expect(split(decl, 1).states.hover).toEqual({ opacity: 0.6, zIndex: 1 });
  });

  it('declares a state a screen size alone changes at every width', () => {
    const out = split({ '@md': { ':hover': { opacity: 0.6 } } }, 0);

    expect(out.declared).toEqual(['hover']);
    expect(out.states.hover).toEqual({});
  });

  it('keeps a stated size over the role a screen size brings', () => {
    const decl = { text: 'label', fontSize: 13, '@md': { text: 'title' } };

    const { rest } = split(decl, 1);

    expect(rest).toEqual({ ...split({ text: 'title' }, 1).rest, fontSize: 13 });
  });

  it('keeps a disc round when a screen size makes it larger', () => {
    const decl = { radius: 'circle', w: 8, h: 8, '@md': { w: 12, h: 12 } };

    expect(split(decl, 1).rest).toEqual({ width: 12, height: 12, borderRadius: 6 });
  });

  it.each([
    [{ ':hover': { '@md': { p: 4 } } }, "'@md' goes around ':hover', not inside it"],
    [{ ':hover': { ':press': { p: 4 } } }, "':press' cannot go inside ':hover'"],
    [{ '@md': { '@lg': { p: 4 } } }, "'@lg' cannot go inside another screen size"],
    [{ ':hover': 'accent' }, "':hover' takes a block of styles"],
  ])('says how to write %o', (decl, message) => {
    expect(() => split(decl, 0)).toThrow(message);
  });

  it('skips a block left undefined', () => {
    expect(split({ p: 4, ':hover': undefined }, 0).declared).toEqual([]);
  });
});
