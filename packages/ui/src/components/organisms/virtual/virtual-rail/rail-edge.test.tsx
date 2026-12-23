// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { declared } from '#ui/testing';
import { edgeWidth, RailEdge } from './rail-edge.component';

afterEach(cleanup);

const FADE_PX = 200;
const BLEED_PX = 32;

function strip(side: 'start' | 'end', shown = true): HTMLElement {
  const { container } = render(
    <RailEdge side={side} shown={shown} arrow={false} onPress={vi.fn()} width={FADE_PX} />,
  );
  return container.firstElementChild as HTMLElement;
}

function stops(css: string): (readonly [number, number])[] {
  return [...css.matchAll(/rgba?\(10, 10, 12(?:, ([\d.]+))?\) (\d+)px/g)].map(
    ([, alpha, at]) => [alpha === undefined ? 1 : Number(alpha), Number(at)] as const,
  );
}

describe('a rail edge', () => {
  it('covers the row with the page ground rather than masking it away', () => {
    const edge = strip('start');

    expect(declared(edge, 'mask-image')).toBeNull();
    expect(declared(edge, 'background-image') ?? '').toContain('linear-gradient(to right');
  });

  it('runs its fade from the far end at the other side of the row', () => {
    const edge = strip('end');

    expect(declared(edge, 'background-image') ?? '').toContain('linear-gradient(to left');
  });

  it('holds the ground solid across the bleed, then clears over the fade', () => {
    const edge = strip('start');

    const curve = stops(declared(edge, 'background-image') ?? '');

    expect(curve.filter(([, at]) => at <= BLEED_PX).every(([alpha]) => alpha === 1)).toBe(true);
    expect(curve.at(-1)).toEqual([0, BLEED_PX + FADE_PX]);
  });

  it('thins monotonically, so the row never comes back through a band', () => {
    const edge = strip('start');

    const curve = stops(declared(edge, 'background-image') ?? '');

    for (let at = 1; at < curve.length; at++) {
      const [alpha, position] = curve[at] ?? [0, 0];
      const [before, previous] = curve[at - 1] ?? [0, 0];
      expect(alpha).toBeLessThanOrEqual(before);
      expect(position).toBeGreaterThanOrEqual(previous);
    }
  });

  it('hides an end that cannot scroll instead of half-fading it', () => {
    const resting = strip('start', false);
    const scrollable = strip('start');

    expect(declared(resting, 'opacity')).toBe('0');
    expect(declared(scrollable, 'opacity')).toBe('1');
  });
});

describe('the paging arrow of a rail edge', () => {
  it.each([
    ['start', 'Show previous'],
    ['end', 'Show next'],
  ] as const)('pages the row from its %s, and says which way', (side, label) => {
    const onPress = vi.fn();
    render(<RailEdge side={side} shown arrow onPress={onPress} width={FADE_PX} />);

    fireEvent.click(screen.getByRole('button', { name: label }));

    expect(onPress).toHaveBeenCalledOnce();
  });

  it('stays out of the tab order', () => {
    render(<RailEdge side="end" shown arrow onPress={vi.fn()} width={FADE_PX} />);

    expect(screen.getByRole('button').getAttribute('tabindex')).toBe('-1');
  });

  it('shows only for a pointer', () => {
    render(<RailEdge side="end" shown arrow={false} onPress={vi.fn()} width={FADE_PX} />);

    expect(declared(screen.getByRole('button'), 'opacity')).toBe('0');
  });
});

describe('edgeWidth', () => {
  it('is a fraction of the row, so one number is not wrong at both sizes', () => {
    expect(edgeWidth(1920)).toBe(288);
    expect(edgeWidth(560)).toBe(88);
    // The share, not a constant: a wider row gets a wider fade.
    expect(edgeWidth(1200)).toBeGreaterThan(edgeWidth(700));
  });

  it('never gets too thin to read as a fade, nor wide enough to eat the row', () => {
    expect(edgeWidth(200)).toBe(88);
    expect(edgeWidth(0)).toBe(88);
    expect(edgeWidth(4000)).toBe(300);
    // And never more than a fifth of the row it is fading.
    for (const row of [560, 700, 1000, 1400, 1920]) {
      expect(edgeWidth(row) / row).toBeLessThan(0.2);
    }
  });
});
