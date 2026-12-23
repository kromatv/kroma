import { describe, expect, it } from 'vitest';
import { DEFAULT_SUB_APPEARANCE, type SubtitleAppearance } from './subtitle-appearance';
import { subtitleStyle, subtitleWindowStyle, withOpacity } from './subtitle-style';

const base = (over: Partial<SubtitleAppearance> = {}): SubtitleAppearance => ({
  ...DEFAULT_SUB_APPEARANCE,
  ...over,
});

describe('subtitleStyle', () => {
  it('maps each size to its pixel value', () => {
    expect(subtitleStyle(base({ size: 'sm' })).fontSize).toBe(26);
    expect(subtitleStyle(base({ size: 'md' })).fontSize).toBe(36);
    expect(subtitleStyle(base({ size: 'lg' })).fontSize).toBe(48);
    expect(subtitleStyle(base({ size: 'xl' })).fontSize).toBe(62);
  });

  it('sets the lines three tenths of the size apart, in whole pixels', () => {
    const heights = (['sm', 'md', 'lg', 'xl'] as const).map(
      (size) => subtitleStyle(base({ size })).lineHeight,
    );

    expect(heights).toEqual([34, 47, 62, 81]);
  });

  it('gives every CEA-708 font style a stack, and passes the colour through', () => {
    expect(String(subtitleStyle(base({ font: 'default' })).fontFamily)).toContain('Hanken Grotesk');
    expect(String(subtitleStyle(base({ font: 'propSerif' })).fontFamily)).toContain('Georgia');
    expect(String(subtitleStyle(base({ font: 'monoSerif' })).fontFamily)).toContain('Courier');
    expect(String(subtitleStyle(base({ font: 'monoSans' })).fontFamily)).toContain('SF Mono');
    expect(String(subtitleStyle(base({ font: 'propSans' })).fontFamily)).toContain('Arial');
    expect(String(subtitleStyle(base({ font: 'casual' })).fontFamily)).toContain('Comic Sans');
    expect(String(subtitleStyle(base({ font: 'cursive' })).fontFamily)).toContain('cursive');
    // The colour carries the text opacity, so it comes back rgba().
    expect(subtitleStyle(base({ color: '#FFFF00' })).color).toBe('rgba(255, 255, 0, 1)');
  });

  it('renders small capitals as a variant rather than a family', () => {
    expect(subtitleStyle(base({ font: 'smallCaps' })).fontVariant).toEqual(['small-caps']);
  });

  // Text opacity rides in the colour, not as node opacity: the same node carries
  // the background box, and each of CEA-708's three layers owns its own opacity.
  it('folds text opacity into the colour, clamped into [0.2, 1]', () => {
    const at = (opacity: number) => subtitleStyle(base({ color: '#FFFFFF', opacity })).color;
    expect(at(100)).toBe('rgba(255, 255, 255, 1)');
    expect(at(50)).toBe('rgba(255, 255, 255, 0.5)');
    expect(at(0)).toBe('rgba(255, 255, 255, 0.2)');
    expect(at(500)).toBe('rgba(255, 255, 255, 1)');
    expect(subtitleStyle(base()).opacity).toBeUndefined();
  });

  it('never dims the background along with the text', () => {
    const css = subtitleStyle(base({ opacity: 20, bgColor: '#000000', bgOpacity: 100 }));
    expect(css.backgroundColor).toBe('rgba(0, 0, 0, 1)');
    expect(css.opacity).toBeUndefined();
  });

  // The edge treatment differs per platform (React Native supports one shadow,
  // the web four). These assertions run against the web implementation, which is
  // what the runner resolves (see vitest's resolve.extensions).
  it('shadow edge sets a text shadow and no padding or background', () => {
    const css = subtitleStyle(base({ edge: 'shadow' }));
    expect(String(Reflect.get(css, 'textShadow'))).toContain('rgba(0,0,0,.92)');
    expect(css.paddingHorizontal).toBeUndefined();
    expect(css.backgroundColor).toBeUndefined();
  });

  it('uniform edge renders a four-corner stroke', () => {
    const css = subtitleStyle(base({ edge: 'uniform' }));
    expect(String(Reflect.get(css, 'textShadow'))).toContain('-1.5px -1.5px 0 #000');
  });

  it('raised and depressed offset in opposite directions', () => {
    const raised = String(Reflect.get(subtitleStyle(base({ edge: 'raised' })), 'textShadow'));
    const depressed = String(Reflect.get(subtitleStyle(base({ edge: 'depressed' })), 'textShadow'));
    expect(raised).toContain('1px 1px 0 #000');
    expect(depressed).toContain('-1px -1px 0 #000');
    expect(raised).not.toBe(depressed);
  });

  it('none edge has neither shadow nor background', () => {
    const css = subtitleStyle(base({ edge: 'none' }));
    expect(Reflect.get(css, 'textShadow')).toBeUndefined();
    expect(css.backgroundColor).toBeUndefined();
  });

  it('draws the background from its own colour and opacity, independent of the edge', () => {
    const css = subtitleStyle(base({ edge: 'shadow', bgColor: '#FF0000', bgOpacity: 50 }));
    expect(css.backgroundColor).toBe('rgba(255, 0, 0, 0.5)');
    expect(css.paddingVertical).toBe(4);
    expect(css.paddingHorizontal).toBe(16);
    expect(String(Reflect.get(css, 'textShadow'))).toContain('rgba(0,0,0,.92)');
  });

  it('draws the background from the first percent', () => {
    const css = subtitleStyle(base({ bgColor: '#FF0000', bgOpacity: 1 }));

    expect(css.backgroundColor).toBe('rgba(255, 0, 0, 0.01)');
  });

  it('omits the background entirely at zero opacity', () => {
    const css = subtitleStyle(base({ bgOpacity: 0 }));
    expect(css.backgroundColor).toBeUndefined();
    expect(css.paddingHorizontal).toBeUndefined();
  });
});

describe('subtitleWindowStyle', () => {
  it('is empty until the window has opacity', () => {
    expect(subtitleWindowStyle(base({ windowOpacity: 0 }))).toEqual({});
  });

  it('paints the window from the first percent', () => {
    const css = subtitleWindowStyle(base({ windowColor: '#0000FF', windowOpacity: 1 }));

    expect(css.backgroundColor).toBe('rgba(0, 0, 255, 0.01)');
  });

  it('paints the window in its own colour', () => {
    const css = subtitleWindowStyle(base({ windowColor: '#0000FF', windowOpacity: 40 }));
    expect(css.backgroundColor).toBe('rgba(0, 0, 255, 0.4)');
  });
});

describe('withOpacity', () => {
  it('converts #RRGGBB + percent into rgba, clamped', () => {
    expect(withOpacity('#FFFFFF', 100)).toBe('rgba(255, 255, 255, 1)');
    expect(withOpacity('#00FF00', 0)).toBe('rgba(0, 255, 0, 0)');
    expect(withOpacity('#000000', 250)).toBe('rgba(0, 0, 0, 1)');
    expect(withOpacity('#000000', -10)).toBe('rgba(0, 0, 0, 0)');
  });

  it('accepts the three-digit form', () => {
    expect(withOpacity('#F00', 100)).toBe('rgba(255, 0, 0, 1)');
  });
});
