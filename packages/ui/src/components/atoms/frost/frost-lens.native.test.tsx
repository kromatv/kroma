// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { Animated } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import type { GlassBackdropProps } from './frost.component';
import { FrostLens } from './frost-lens.component';

const PLACE = { x: 8, y: 6, width: 60, height: 44 };
const FILL = { borderRadius: 22, backgroundColor: 'rgba(255, 255, 255, 0.12)' };

afterEach(() => {
  vi.restoreAllMocks();
});

function lens(glass?: (props: GlassBackdropProps) => null) {
  const draw = (lifted: boolean) => (
    <KitProvider config={{ glass, ground: 'dark' }}>
      <FrostLens rect={PLACE} durationMs={200} lifted={lifted} style={FILL} />
    </KitProvider>
  );
  const { container, rerender } = render(draw(false));
  return { container, lift: () => rerender(draw(true)), drop: () => rerender(draw(false)) };
}

const fills = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('div'), (node) => getComputedStyle(node).backgroundColor);

describe('the lens of a bar', () => {
  it('is a glass of its own in the colour and at the corners of its fill', () => {
    const glass = vi.fn((_props: GlassBackdropProps) => null);

    const { container } = lens(glass);

    expect(glass.mock.lastCall?.[0]).toMatchObject({ kind: 'lens', wash: FILL.backgroundColor });
    expect(glass.mock.lastCall?.[0].style).toContainEqual({ borderRadius: 22 });
    expect(fills(container)).not.toContain(FILL.backgroundColor);
  });

  it('swells while a finger holds it and settles when it is let go', () => {
    const { lift, drop } = lens(() => null);
    const timing = vi.spyOn(Animated, 'timing');
    const targets = () => timing.mock.calls.map(([, { toValue }]) => toValue);

    lift();
    const lifted = targets();
    drop();

    expect(lifted).toEqual([1.22]);
    expect(targets()).toEqual([1.22, 1]);
  });

  it('is its fill where the platform draws no glass', () => {
    const { container } = lens();

    expect(fills(container)).toContain(FILL.backgroundColor);
  });
});
