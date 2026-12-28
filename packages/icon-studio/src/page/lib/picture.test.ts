import { expect, it } from 'vitest';
import type { Ground } from '../../design/icon-design';
import { groundCss, pictureUrl, rampOf } from './picture';

const stops = [
  { ink: '#FFFFFF', at: 1 },
  { ink: '#000000', at: 1 / 3 },
];

it('holds an SVG in an address, accents and all', () => {
  const url = pictureUrl('<svg><title>Été</title></svg>');

  const bytes = Uint8Array.from(atob(url.split(',')[1] ?? ''), (byte) => byte.charCodeAt(0));
  expect(url).toMatch(/^data:image\/svg\+xml;base64,/);
  expect(new TextDecoder().decode(bytes)).toBe('<svg><title>Été</title></svg>');
});

it.each<[Ground, string]>([
  [{ kind: 'plain', ink: '#112233' }, 'linear-gradient(90deg, #112233, #112233)'],
  [{ kind: 'linear', stops, angle: 45 }, 'linear-gradient(45deg, #000000 33.33%, #FFFFFF 100%)'],
  [
    { kind: 'radial', stops, x: 0.25, y: 0.5, reach: 0.7 },
    'radial-gradient(70% 70% at 25% 50%, #000000 33.33%, #FFFFFF 100%)',
  ],
])('paints %j in CSS', (ground, css) => {
  expect(groundCss(ground)).toBe(css);
});

it('lays the colours of a radial ground left to right', () => {
  expect(rampOf({ kind: 'radial', stops, x: 0, y: 0, reach: 1 })).toBe(
    'linear-gradient(90deg, #000000 33.33%, #FFFFFF 100%)',
  );
});
