import { describe, expect, it } from 'vitest';
import { whiteInkOn } from '../format/contrast.fixture';
import { type ModuleTint, moduleTint, tintRamp } from './module-tint';

const NEUTRAL = { from: '#2A2A33', to: '#1C1C22' };
const READABLE = 4.5;
const FAINTEST_INK = 0.84;

const drawing = (svg: string) => `data:image/svg+xml;base64,${btoa(svg)}`;
const painted = (...inks: string[]) =>
  drawing(`<svg>${inks.map((ink) => `<stop stop-color="${ink}"/>`).join('')}</svg>`);

const channelsOf = (hex: string) =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

const contrastOn = (ground: string) => whiteInkOn(channelsOf(ground), FAINTEST_INK);

const faintest = ({ from, to }: ModuleTint) => Math.min(contrastOn(from), contrastOn(to));

describe('moduleTint', () => {
  it('keeps the colours of an icon that are dark enough as they are', () => {
    expect(moduleTint(painted('#0B3866', '#4A00E0'))).toEqual({ from: '#0B3866', to: '#4A00E0' });
  });

  it.each([
    ['#F59E0B', '#FFB020'],
    ['#38EF7D', '#11998E'],
    ['#5DD6EF', '#FF6B6B'],
    ['#CCCCCC', '#B7F0AD'],
  ])('deepens %s and %s until the faintest white text on them is readable', (from, to) => {
    const tint = moduleTint(painted(from, to));

    expect(faintest(tint)).toBeGreaterThanOrEqual(READABLE);
  });

  it('keeps the hue of a colour it deepens', () => {
    expect(moduleTint(painted('#F59E0B', '#8080FF'))).toEqual({ from: '#7d4f00', to: '#4f4fa1' });
  });

  it('leaves out the white of the drawing, and paints both ends with a lone colour', () => {
    const tint = moduleTint(drawing('<svg><path fill="#FFFFFF"/><path fill="#0B3866"/></svg>'));

    expect(tint).toEqual({ from: '#0B3866', to: '#0B3866' });
  });

  it.each([
    ['no icon', undefined],
    ['a photo', 'data:image/png;base64,AAAA'],
    ['a drawing with no colour', drawing('<svg/>')],
    ['a drawing that does not read', 'data:image/svg+xml;base64,%%%'],
  ])('is neutral for %s', (_, icon) => {
    expect(moduleTint(icon)).toEqual(NEUTRAL);
  });
});

describe('tintRamp', () => {
  it('runs from the first colour to the second', () => {
    expect(tintRamp({ from: '#111111', to: '#222222' })).toBe(
      'linear-gradient(135deg, #111111 0%, #222222 100%)',
    );
  });
});
