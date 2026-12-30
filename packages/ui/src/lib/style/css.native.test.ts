import { describe, expect, it, vi } from 'vitest';
import * as native from './css';
import * as web from './css.web';

describe('the native half', () => {
  it('writes the experimental_ prefix React Native needs', () => {
    expect(native.gradient('linear-gradient(158deg, #a 0%, #b 72%)')).toEqual({
      experimental_backgroundImage: 'linear-gradient(158deg, #a 0%, #b 72%)',
    });
    expect(native.bgPosition('50% 28%')).toEqual({ experimental_backgroundPosition: '50% 28%' });
    expect(native.bgSize('cover')).toEqual({ experimental_backgroundSize: 'cover' });
  });

  it.each([
    ['rgba(10, 10, 12, 0.5) 0, #fff 40px', 'rgba(10, 10, 12, 0.5) 0px, #fff 40px'],
    ['#000 40px, transparent 0', '#000 40px, transparent 0px'],
    ['rgba(0, 0, 0, 0) 0%, rgb(0 0 0) 100%', 'rgba(0, 0, 0, 0) 0%, rgb(0 0 0) 100%'],
  ])('gives a stop at 0 the unit React Native will not do without: %s', (written, read) => {
    expect(native.gradient(`linear-gradient(to top, ${written})`)).toEqual({
      experimental_backgroundImage: `linear-gradient(to top, ${read})`,
    });
  });

  it('returns nothing for the two features native cannot express', () => {
    expect(native.maskImage('linear-gradient(to right, transparent, #000 32px)')).toEqual({});
    expect(native.backdropBlur(12)).toEqual({});
    expect(native.backdropFrost(12)).toEqual({});
    expect(native.fieldSizing()).toEqual({});
  });

  it('promotes nothing: the OS compositor already decides layers', () => {
    expect(native.promote()).toEqual({});
  });
});

describe('the web half', () => {
  it('writes the plain CSS names react-native-web passes through', () => {
    expect(web.gradient('linear-gradient(158deg, #a 0%, #b 72%)')).toEqual({
      backgroundImage: 'linear-gradient(158deg, #a 0%, #b 72%)',
    });
    expect(web.bgPosition('50% 28%')).toEqual({ backgroundPosition: '50% 28%' });
    expect(web.bgSize('cover')).toEqual({ backgroundSize: 'cover' });
  });

  it('really masks, which is the half native cannot do', () => {
    expect(web.maskImage('linear-gradient(to right, transparent, #000 32px)')).toEqual({
      maskImage: 'linear-gradient(to right, transparent, #000 32px)',
    });
  });

  it('blurs with the -webkit- spelling alongside, for the 2019 TV WebKits', () => {
    // The WebKits of Tizen and webOS only know the prefixed one.
    expect(web.backdropBlur(12)).toEqual({
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
    });
  });

  it('tones a frost to the ground it is on, and to nothing where no sheet says how', () => {
    const filter = 'blur(12px) var(--frost-tone, saturate(1))';

    expect(web.backdropFrost(12)).toEqual({ backdropFilter: filter, WebkitBackdropFilter: filter });
  });

  it('promotes with translateZ(0) plus willChange', () => {
    expect(web.promote()).toEqual({ transform: 'translateZ(0)', willChange: 'transform' });
  });

  it('gives a television the same blur, for its switch to turn off', async () => {
    Object.assign(globalThis, { __KROMA_TV_TIER__: true });
    vi.resetModules();
    try {
      const tv = await import('./css.web');
      expect(tv.backdropBlur(12)).toEqual({
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      });
    } finally {
      Reflect.deleteProperty(globalThis, '__KROMA_TV_TIER__');
      vi.resetModules();
    }
  });
});

describe('the two halves together', () => {
  it('expose exactly the same helpers', () => {
    expect(Object.keys(web).sort()).toEqual(Object.keys(native).sort());
  });

  it('agree that a gradient is a real feature on both', () => {
    const css = 'linear-gradient(180deg, #000, #fff)';
    expect(Object.values(native.gradient(css))).toEqual([css]);
    expect(Object.values(web.gradient(css))).toEqual([css]);
  });

  it('agree that mask and blur are web-only', () => {
    expect(native.maskImage('x')).toEqual({});
    expect(native.backdropBlur(1)).toEqual({});
    expect(Object.keys(web.maskImage('x'))).toHaveLength(1);
    expect(Object.keys(web.backdropBlur(1))).toHaveLength(2);
  });
});
