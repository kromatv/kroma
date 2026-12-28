import { moduleTint } from '@kromatv/core';
import { isStillSvg } from '@kromatv/registry';
import { expect, it } from 'vitest';
import { FIRST_DESIGN, type Ground, IconDesign } from './icon-design';
import { BELL, designOf } from './icon-design.fixture';
import { iconSvg, pictureOf } from './icon-svg';

it('draws a full square of the ground first, then the glyph in its ink', () => {
  const design = designOf({ glyph: BELL, ink: '#18181B', shadow: 0, gloss: 0, size: 0.5 });

  const svg = pictureOf(design);

  expect(svg).toMatch(/^<svg [^>]*width="512" height="512" viewBox="0 0 512 512">/);
  expect(svg).toContain('<rect width="512" height="512" fill="url(#kroma-ground)"/>');
  expect(svg).toContain(
    `<g id="kroma-glyph" transform="translate(128 128) scale(10.667)" color="#18181B">${BELL.body}</g>`,
  );
});

it('paints a plain ground without a gradient', () => {
  const svg = pictureOf(designOf({ ground: { kind: 'plain', ink: '#DC2626' }, gloss: 0 }));

  expect(svg).toContain('<rect width="512" height="512" fill="#DC2626"/>');
  expect(svg).not.toContain('Gradient');
});

it('paints a radial ground from its centre', () => {
  const ground: Ground = {
    kind: 'radial',
    stops: [
      { ink: '#000000', at: 1 },
      { ink: '#FFD200', at: 0 },
    ],
    x: 0.25,
    y: 0.75,
    reach: 0.7,
  };

  const svg = pictureOf(designOf({ ground }));

  expect(svg).toContain(
    '<radialGradient id="kroma-ground" cx="0.25" cy="0.75" r="0.7"><stop offset="0" stop-color="#FFD200"/><stop offset="1" stop-color="#000000"/></radialGradient>',
  );
});

it('moves and turns the glyph around its own centre', () => {
  const svg = pictureOf(designOf({ glyph: BELL, size: 0.5, x: 40, y: -12, turn: 90 }));

  expect(svg).toContain('transform="translate(168 116) scale(10.667) rotate(90 12 12)"');
});

it('fits the longest side of a drawing that is not square', () => {
  const wide = { ...BELL, box: [10, 20, 100, 50] } satisfies IconDesign['glyph'];

  const svg = pictureOf(designOf({ glyph: wide, size: 0.5 }));

  expect(svg).toContain('transform="translate(102.4 140.8) scale(2.56)"');
});

it('leaves out every finish that is off', () => {
  const svg = pictureOf(designOf({ shadow: 0, gloss: 0, grain: 0 }));

  expect(svg).not.toContain('<filter');
  expect(svg).not.toContain('<use');
  expect(svg).toContain('<g id="kroma-finish"/>');
});

it('casts the shadow from the glyph, under it', () => {
  const svg = pictureOf(designOf({ shadow: 1 }));

  expect(svg).toContain('<feGaussianBlur in="SourceAlpha" stdDeviation="20"/><feOffset dy="20"/>');
  expect(svg).toContain('<use href="#kroma-glyph" filter="url(#kroma-shadow)" opacity="0.7"/>');
  expect(svg.indexOf('<use')).toBeLessThan(svg.indexOf('<g id="kroma-glyph"'));
});

it('lays the gloss, then the grain, over the glyph', () => {
  const svg = pictureOf(designOf({ gloss: 0.5, grain: 1, grainSize: 0.5 }));

  expect(svg).toContain(
    '<stop offset="0" stop-color="#FFFFFF" stop-opacity="0.275"/><stop offset="0.55" stop-color="#FFFFFF" stop-opacity="0.06"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>',
  );
  expect(svg).toContain('baseFrequency="1.3"');
  expect(svg).toContain('<feColorMatrix type="saturate" values="0"/>');
  expect(svg).toMatch(
    /<g id="kroma-finish"><rect [^>]*fill="url\(#kroma-gloss\)"\/><rect [^>]*filter="url\(#kroma-grain\)" opacity="0.5"/,
  );
});

it('names the module and stays a drawing a registry accepts', () => {
  const svg = iconSvg(designOf({ shadow: 1, gloss: 1, grain: 1 }), 'Films & "shows"');

  expect(svg).toContain('<title>Films &amp; &quot;shows&quot;</title>');
  expect(isStillSvg(svg)).toBe(true);
  expect(svg.endsWith('</svg>\n')).toBe(true);
});

it('gives KROMA the colours of the ground for the cover of the module', () => {
  const dark: Ground = {
    kind: 'linear',
    stops: [
      { ink: '#4A00E0', at: 0 },
      { ink: '#200122', at: 1 },
    ],
    angle: 45,
  };
  const svg = iconSvg(designOf({ ground: dark, shadow: 1, gloss: 1, grain: 1 }), 'A');

  const tint = moduleTint(`data:image/svg+xml;base64,${btoa(svg)}`);

  expect(tint).toEqual({ from: '#4A00E0', to: '#200122' });
});

it('starts from a design its own rules accept', () => {
  expect(IconDesign.parse(FIRST_DESIGN)).toEqual(FIRST_DESIGN);
});
