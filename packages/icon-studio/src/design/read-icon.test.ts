import { expect, it } from 'vitest';
import { GROUNDS } from './grounds';
import { FIRST_DESIGN, type IconDesign } from './icon-design';
import { BELL, designOf } from './icon-design.fixture';
import { iconSvg } from './icon-svg';
import { readIcon } from './read-icon';

const GLARE =
  '<radialGradient id="icon-studio-glare" cx="0.28" cy="0.22" r="0.85"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.11"/></radialGradient>';

const earlier = (glyph: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>Torrents</title><defs><linearGradient id="icon-studio-bg" x1="0.146" y1="0.854" x2="0.854" y2="0.146"><stop offset="0" stop-color="#3f5efb"/><stop offset="1" stop-color="#FC466B"/></linearGradient>${GLARE}</defs><rect width="512" height="512" fill="url(#icon-studio-bg)"/>${glyph}<rect width="512" height="512" fill="url(#icon-studio-glare)"/></svg>`;

it('opens an icon as the studio left it', () => {
  const design: IconDesign = {
    ground: { kind: 'plain', ink: '#DC2626' },
    glyph: { ...BELL, name: 'a "quoted" <name> & more.svg', body: `<g>${BELL.body}</g>` },
    ink: '#18181B',
    size: 0.4,
    x: 12,
    y: -30,
    turn: 15,
    shadow: 0.5,
    gloss: 0.25,
    grain: 0.75,
    grainSize: 2,
  };

  expect(readIcon(iconSvg(design, 'Bell'))).toEqual(design);
});

it.each(GROUNDS)('opens letters on $id again', ({ ground }) => {
  const design = designOf({ ground, glyph: { kind: 'letters', text: 'K', weight: '900' } });

  expect(readIcon(iconSvg(design, 'K'))).toEqual(design);
});

it('finds the ground, the glyph and the gloss of an icon drawn before the studio', () => {
  const svg = earlier(
    '<g transform="translate(122.88 122.88) scale(11.093)" color="#FFFFFF"><path stroke="currentColor" d="M4 13V5"/></g>',
  );

  expect(readIcon(svg)).toEqual({
    ...FIRST_DESIGN,
    ground: {
      kind: 'linear',
      stops: [
        { ink: '#3F5EFB', at: 0 },
        { ink: '#FC466B', at: 1 },
      ],
      angle: 45,
    },
    glyph: {
      kind: 'drawing',
      name: 'icon.svg',
      body: '<path stroke="currentColor" d="M4 13V5"/>',
      box: [0, 0, 24, 24],
    },
    ink: '#FFFFFF',
    size: 0.52,
    shadow: 0,
    gloss: 0.2,
  });
});

it('keeps how an earlier glyph was painted, in the ink of the design', () => {
  const svg = earlier(
    '<g transform="translate(0 0) scale(10)" fill="none" stroke="#FFE4D6" stroke-width="1.8"><path d="M4 5"/></g>',
  );

  expect(readIcon(svg)).toMatchObject({
    ink: '#FFE4D6',
    x: -136,
    y: -136,
    glyph: {
      body: '<g fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5"/></g>',
    },
  });
});

it('draws an earlier glyph in white when no colour of its own can be read', () => {
  const svg = earlier(`<g transform="translate(0 0) scale(10)" fill='tomato'><path d="M4 5"/></g>`);

  expect(readIcon(svg)).toMatchObject({
    ink: '#FFFFFF',
    glyph: { body: '<g fill="tomato"><path d="M4 5"/></g>' },
  });
});

it('keeps the one paint an earlier glyph had, on a ground without a gloss', () => {
  const svg = earlier('<g transform="translate(0 0) scale(10)" fill="#FFE4D6"><path d="M4 5"/></g>')
    .replace(GLARE, '')
    .replace(/<rect[^>]*glare[^>]*>/, '');

  expect(readIcon(svg)).toMatchObject({
    ink: '#FFE4D6',
    gloss: 0,
    glyph: { body: '<g fill="currentColor"><path d="M4 5"/></g>' },
  });
});

it('reads no gloss in a last square that says no opacity', () => {
  const svg = earlier('<path d="M0 0"/>').replace(' stop-opacity="0.11"', '');

  expect(readIcon(svg)?.gloss).toBe(0);
});

it('keeps an earlier glyph drawn straight on the canvas in place', () => {
  const svg = earlier('<path d="M100 100h300" fill="#FFC230"/><path d="M0 0"/>');

  expect(readIcon(svg)).toMatchObject({
    size: 1,
    x: 0,
    y: 0,
    glyph: {
      body: '<path d="M100 100h300" fill="#FFC230"/><path d="M0 0"/>',
      box: [0, 0, 512, 512],
    },
  });
});

it('takes the picture whole when its glyph is larger than an icon can hold', () => {
  const svg = earlier(
    '<g transform="translate(0 0) scale(40)" fill="#FFE4D6"><path d="M4 5"/></g>',
  );

  expect(readIcon(svg)).toMatchObject({ size: 1, gloss: 0, ground: FIRST_DESIGN.ground });
});

it('takes the picture whole when what it says of itself is not of the studio', () => {
  const svg =
    '<svg viewBox="0 0 100 50"><metadata>{"title":"Bell"}</metadata><circle r="4"/></svg>';

  expect(readIcon(svg)).toMatchObject({ size: 1, glyph: { box: [0, 0, 100, 50] } });
});

it('reads an earlier radial ground', () => {
  const svg = earlier('<path d="M0 0"/>').replace(
    /<linearGradient.*<\/linearGradient>/,
    '<radialGradient id="icon-studio-bg" cx="0.5" cy="0.4" r="0.7"><stop offset="0" stop-color="#434343"/><stop offset="1" stop-color="#000000"/></radialGradient>',
  );

  expect(readIcon(svg)?.ground).toMatchObject({ kind: 'radial', x: 0.5, y: 0.4, reach: 0.7 });
});

it('takes any other picture whole, over a ground of its own', () => {
  const svg = '<svg viewBox="0 0 100 50"><circle r="4"/></svg>';

  expect(readIcon(svg)).toMatchObject({
    ground: FIRST_DESIGN.ground,
    size: 1,
    glyph: { name: 'icon.svg', body: '<circle r="4"/>', box: [0, 0, 100, 50] },
  });
});

it.each([
  ['id="icon-studio-bg"', 'id="other"'],
  [' stop-color="#3f5efb"', ''],
])('takes the picture whole when its square cannot be read without %s', (part, instead) => {
  const svg = earlier('<path d="M0 0"/>').replace(part, instead);

  expect(readIcon(svg)).toMatchObject({ size: 1, gloss: 0, ground: FIRST_DESIGN.ground });
});

it('reads nothing in a file that is not a drawing', () => {
  expect(readIcon('PNG')).toBeNull();
});
