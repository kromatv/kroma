// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { declared } from '#ui/testing';
import { GlideBox } from './glide-box.component';
import type { GlideRect } from './glide-box-types';

const FIRST: GlideRect = { x: 8, y: 4, width: 96, height: 44 };
const NEXT: GlideRect = { x: 8, y: 60, width: 120, height: 40 };

function boxIn(container: HTMLElement): HTMLElement {
  const box = container.querySelector('div');
  if (!box) {
    throw new Error('nothing is drawn');
  }
  return box;
}

function glide(rect: GlideRect | null) {
  const { container, rerender } = render(<GlideBox rect={rect} durationMs={200} />);
  return {
    box: () => boxIn(container),
    move: (to: GlideRect | null) => rerender(<GlideBox rect={to} durationMs={200} />),
  };
}

const placed = ({ style }: HTMLElement) => [style.left, style.top, style.width, style.height];

describe('a box that glides both ways, on the web', () => {
  it('fades in where it first stands', () => {
    const { box } = glide(FIRST);

    expect(placed(box())).toEqual(['8px', '4px', '96px', '44px']);
    expect(declared(box(), 'transition-property')).toBe('opacity');
    expect(box().style.opacity).toBe('1');
  });

  it('travels to the next place over the time it is given', () => {
    const { box, move } = glide(FIRST);

    move(NEXT);

    expect(placed(box())).toEqual(['8px', '60px', '120px', '40px']);
    expect(declared(box(), 'transition-property')).toBe('left, top, width, height, opacity');
    expect(declared(box(), 'transition-duration')).toBe('200ms');
  });

  it('is still arriving when it is handed the same place again', () => {
    const { box, move } = glide(FIRST);

    move({ ...FIRST });

    expect(declared(box(), 'transition-property')).toBe('opacity');
  });

  it('fades out where it stands, and travels when it comes back elsewhere', () => {
    const { box, move } = glide(FIRST);

    move(null);
    const gone = [box().style.top, box().style.opacity];
    move(NEXT);

    expect(gone).toEqual(['4px', '0']);
    expect([box().style.top, box().style.opacity]).toEqual(['60px', '1']);
    expect(declared(box(), 'transition-property')).toBe('left, top, width, height, opacity');
  });
});
