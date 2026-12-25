// @vitest-environment jsdom
//
// How a restatement reaches a browser, and why it is a sheet: the ground switch
// is an attribute, so a theme written as inline properties would outrank it and
// pin every token it touched.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStyleTestHost } from '#ui/testing-style';
import { createTheme, createThemeRuntime, KROMA, KROMA_LIGHT } from './theme';
import { frostTone } from './tokens/effects';

const styleHost = createStyleTestHost();
const { applyTheme, setTheme, themeVersion, applyMode } = styleHost;

const sheet = () => document.getElementById('kroma-theme-test')?.textContent ?? '';

// The token sheet, as a page always has it before a theme is applied: it is
// where the derived properties (the alpha steps) are declared, and so what a
// restatement reads to know which ones it has to carry.
beforeAll(() => {
  const tokens = document.createElement('style');
  tokens.textContent = ':root{--kroma-text:#FFF;--kroma-text-75:rgba(255,255,255,0.75)}';
  document.head.append(tokens);
  return () => tokens.remove();
});

beforeEach(() => {
  const host = document.createElement('div');
  document.body.append(host);
  const detach = styleHost.runtime.theme.attach(host, 'test');
  return () => {
    detach();
    host.remove();
  };
});

afterEach(() => {
  setTheme(KROMA);
  applyMode('system');
});

describe('publishing a theme', () => {
  it('writes only what the theme restated, never the tokens it left alone', () => {
    setTheme(createTheme({ colors: { accent: '#FF0000' } }));

    expect(sheet()).toContain('--kroma-accent:#FF0000');
    expect(sheet()).not.toContain('--kroma-bg');
  });

  it('leaves the root element alone, so no ground can be outranked', () => {
    setTheme(createTheme({ colors: { accent: '#FF0000' } }));

    expect(document.documentElement.style.getPropertyValue('--kroma-accent')).toBe('');
  });

  it('paints one theme in both grounds when it names only one', () => {
    setTheme(createTheme({ colors: { accent: '#FF0000' } }));

    expect(sheet()).toContain('[data-kroma-theme="test"]{--kroma-accent:#FF0000}');
    expect(sheet()).toContain(
      '[data-kroma-theme="test"][data-theme="light"]{--kroma-accent:#FF0000}',
    );
  });

  // The unstamped document - `system`, the default - is painted by a rule
  // carrying a `:not()`, so a plainer selector loses to it however late it
  // arrives. This is the block that made a theme reach a page nobody had
  // stamped a ground on.
  it('answers the system ground with the selector the token sheet uses for it', () => {
    setTheme(createTheme({ colors: { accent: '#FF0000' } }));

    expect(sheet()).toContain(
      '@media(prefers-color-scheme:light){[data-kroma-theme="test"]:not([data-theme]){--kroma-accent:#FF0000}}',
    );
  });

  it('gives a ground-aware theme a block per ground', () => {
    const dark = createTheme({ colors: { bg: '#050807' } });
    const light = createTheme({ colors: { bg: '#F2F5F3' } });
    setTheme(dark, light);

    const ink = `{--kroma-bg:#050807;--frost-tone:${frostTone.dark}}`;
    const paper = `{--kroma-bg:#F2F5F3;--frost-tone:${frostTone.light}}`;

    expect(sheet()).toContain(`[data-kroma-theme="test"]${ink}`);
    expect(sheet()).toContain(`[data-kroma-theme="test"][data-theme="light"]${paper}`);
    expect(sheet()).toContain(
      '@media(prefers-color-scheme:light){[data-kroma-theme="test"]:not([data-theme])',
    );
  });

  it('repaints a pinned ground of its own root in its colours, not the stock ones', () => {
    const dark = createTheme({ colors: { accent: '#5CC8FF' } });
    const light = createTheme({ colors: { accent: '#0B5E8C' } });
    setTheme(dark, light);

    expect(sheet()).toContain(
      '[data-kroma-ground="test"][data-theme="dark"]{--kroma-accent:#5CC8FF}',
    );
    expect(sheet()).toContain(
      '[data-kroma-ground="test"][data-theme="light"]{--kroma-accent:#0B5E8C}',
    );
  });

  it('hands a ground-aware theme back to the cascade, so a JS read follows too', () => {
    const dark = createTheme({ colors: { bg: '#050807' } });
    const light = createTheme({ colors: { bg: '#F2F5F3' } });
    setTheme(dark, light);

    expect(KROMA.colors.bg).toBe('var(--kroma-bg)');
    expect(dark.colors.bg).toBe('#050807');
    expect(sheet()).toContain('--kroma-bg');
  });

  it('keeps a lone theme literal, which is what pins KROMA_LIGHT on a browser', () => {
    setTheme(KROMA_LIGHT);

    expect(KROMA_LIGHT.colors.bg.startsWith('#')).toBe(true);
  });

  // A palette token is not one property: the build emits one per alpha step the
  // source asks for. A theme that restated `text` and stopped there left every
  // `text/75` holding the built-in ink, which is a label that vanishes rather
  // than a label in the wrong colour.
  it('carries a restated colour into the alpha steps derived from it', () => {
    setTheme(createTheme({ colors: { text: '#050807' } }));

    expect(sheet()).toContain('--kroma-text:#050807');
    expect(sheet()).toContain('--kroma-text-75:rgba(5, 8, 7, 0.75)');
  });

  it('scans long hyphenated names once and preserves derived steps', () => {
    const tokens = document.createElement('style');
    tokens.textContent = `:root{--kroma-${'--kroma--'.repeat(20_000)}invalid:0;--kroma-text-12_5:rgba(255,255,255,0.125)}`;
    document.head.append(tokens);
    const host = document.createElement('div');
    document.body.append(host);
    const runtime = createThemeRuntime();
    const detach = runtime.attach(host, 'long-name');
    try {
      runtime.setTheme(createTheme({ colors: { text: '#050807' } }));
      expect(document.getElementById('kroma-theme-long-name')?.textContent).toContain(
        '--kroma-text-12_5:rgba(5, 8, 7, 0.125)',
      );
    } finally {
      detach();
      host.remove();
      tokens.remove();
    }
  });

  it('reads no rule of the page for a theme that restates no colour', () => {
    const rules = vi.spyOn(CSSStyleSheet.prototype, 'cssRules', 'get');
    const host = document.body.appendChild(document.createElement('div'));
    const runtime = createThemeRuntime();

    const detach = runtime.attach(host, 'stock');
    runtime.setTheme(createTheme({ radius: { md: 0 } }));

    expect(document.getElementById('kroma-theme-stock')?.textContent).toContain('--radius-md:0px');
    expect(rules).not.toHaveBeenCalled();
    detach();
    host.remove();
  });

  // The whole point of applying through the cascade: a theme that restates
  // nothing but colour is a stylesheet write, and a version bump would buy one
  // remount of the tree in exchange for a picture that is already correct.
  it('applies a colour-only theme without bumping the version', () => {
    const before = themeVersion();

    applyTheme(createTheme({ colors: { accent: '#00FF00' } }));

    expect(sheet()).toContain('--kroma-accent:#00FF00');
    expect(themeVersion()).toBe(before);
  });

  it('paints a page that comes after a colour-only theme was applied', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const runtime = createThemeRuntime();
    const dark = createTheme({ colors: { accent: '#00FF00' } });
    const light = createTheme({ colors: { accent: '#008800' } });
    runtime.applyTheme(dark, light);

    const detach = runtime.attach(host, 'late');

    const rules = document.getElementById('kroma-theme-late')?.textContent;
    expect(rules).toContain('[data-kroma-theme="late"]{--kroma-accent:#00FF00}');
    expect(rules).toContain('[data-theme="light"]{--kroma-accent:#008800}');
    detach();
    host.remove();
  });

  it('gives the first theme back after a colour-only one', () => {
    applyTheme(createTheme({ colors: { accent: '#00FF00' } }));

    setTheme(KROMA);

    expect(sheet()).toBe('');
  });

  it('carries a radius through the cascade without bumping the version', () => {
    const before = themeVersion();

    applyTheme(createTheme({ radius: { md: 0 } }));

    expect(sheet()).toContain('--radius-md:0px');
    expect(themeVersion()).toBe(before);
  });

  it('carries a face and a restated role through the cascade without bumping', () => {
    const before = themeVersion();

    applyTheme(createTheme({ fonts: { ui: 'Courier New' } }));

    expect(sheet()).toContain('--font-ui:Courier New');
    expect(sheet()).not.toContain('--font-display');
    expect(themeVersion()).toBe(before);
  });

  it('publishes every part of a role a theme restates', () => {
    applyTheme(createTheme({ typeSpec: { body: { size: 18 } } }));

    expect(sheet()).toContain('--type-body-size:18px');
    expect(sheet()).toContain('--type-body-line:28px');
    expect(sheet()).toContain('--type-body-family:var(--font-ui)');
    expect(sheet()).not.toContain('--type-label-size');
  });

  it('bumps for a theme that moves what no property can carry', () => {
    const before = themeVersion();

    applyTheme(createTheme({ typeSpec: { body: { size: 17 } } }));

    expect(themeVersion()).toBeGreaterThan(before);
  });

  it('takes the sheet away with the theme', () => {
    setTheme(createTheme({ colors: { accent: '#FF0000' } }));
    expect(sheet()).not.toBe('');

    setTheme(KROMA);

    expect(document.getElementById('kroma-theme-test')).toBeNull();
  });
});
