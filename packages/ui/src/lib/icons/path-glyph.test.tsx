// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { filled, outline } from './path-glyph';

const drawn = (ui: React.ReactElement) => {
  const svg = render(ui).container.querySelector('svg');
  if (!svg) {
    throw new Error('no drawing');
  }
  return svg;
};

describe('outline', () => {
  it('draws its strokes with a round pen of the colour and weight it is given', () => {
    const Check = outline('check', 'M5 12l5 5l10 -10');

    const svg = drawn(<Check size={32} color="red" stroke={1.5} />);

    expect(svg.getAttribute('width')).toBe('32');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('fill')).toBe('none');
    expect(svg.getAttribute('stroke')).toBe('red');
    expect(svg.getAttribute('stroke-width')).toBe('1.5');
    expect(svg.getAttribute('stroke-linecap')).toBe('round');
    expect(svg.innerHTML).toBe('<path d="M5 12l5 5l10 -10"></path>');
  });

  it('keeps the paint a path has of its own', () => {
    const Dot = outline('dot', 'M0 0h2', { d: 'M1 1h1', fill: 'currentColor' });

    const paths = drawn(<Dot />).querySelectorAll('path');

    expect(paths[0]?.getAttribute('fill')).toBeNull();
    expect(paths[1]?.getAttribute('fill')).toBe('currentColor');
  });

  it('carries its slug as a class, before the class it is given', () => {
    const Check = outline('check', 'M5 12l5 5');

    expect(drawn(<Check />).getAttribute('class')).toBe('tabler-icon tabler-icon-check');
    expect(drawn(<Check className="firm" />).getAttribute('class')).toBe(
      'tabler-icon tabler-icon-check firm',
    );
  });

  it('is hidden from a screen reader, which reads the control around it', () => {
    const Check = outline('check', 'M5 12l5 5');

    expect(drawn(<Check />).getAttribute('aria-hidden')).toBe('true');
  });
});

describe('filled', () => {
  it('draws solid shapes with no pen', () => {
    const Heart = filled('heart-filled', 'M1 1h2v2z', 'M4 4h2v2z');

    const svg = drawn(<Heart color="red" stroke={1.5} />);

    expect(svg.getAttribute('fill')).toBe('red');
    expect(svg.getAttribute('stroke')).toBeNull();
    expect(svg.querySelectorAll('path')).toHaveLength(2);
  });
});
