import { describe, expect, it } from 'vitest';
import { ink, type Paint, withAlpha } from './ink';
import { SAMPLE_BUNDLE } from './sample.fixture';

const paint = ({ vibrant, text }: { vibrant: boolean; text: string }): Paint => ({
  tokens: { ...SAMPLE_BUNDLE.tokens, colors: { text } },
  vibrant,
  font: 'sans-serif',
  imageUrl: (source) => source,
  open: () => undefined,
});

describe('the ink of a widget', () => {
  it('is the token itself on the Home Screen, and nothing for a name it has not', () => {
    expect(ink('text', paint({ vibrant: false, text: '#112233' }))).toBe('#112233');
    expect(ink('gone', paint({ vibrant: true, text: '#112233' }))).toBeUndefined();
  });

  it.each([
    ['#112233', 1],
    ['#11223380', 128 / 255],
    ['#11223300', 0],
    ['rgba(1, 2, 3, 0.5)', 0.5],
    ['white', 1],
  ])('is white at the alpha of %s on the Lock Screen', (color, alpha) => {
    expect(ink('text', paint({ vibrant: true, text: color }))).toBe(
      `rgba(255, 255, 255, ${alpha})`,
    );
  });

  it('gives a colour an alpha for the stop of a gradient', () => {
    expect(withAlpha('#0a10ff', 0.25)).toBe('rgba(10, 16, 255, 0.25)');
  });
});
