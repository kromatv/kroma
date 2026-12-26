import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { declared } from '#ui/testing';
import { edgeWidth, RailEdge } from './rail-edge.component';

function strip(side: 'start' | 'end', shown = true): HTMLElement {
  const { container } = render(
    <RailEdge side={side} shown={shown} arrow={false} onPress={vi.fn()} />,
  );
  return container.firstElementChild as HTMLElement;
}

describe('a rail edge', () => {
  it('lays no colour over the row, whose own mask fades it', () => {
    expect(declared(strip('start'), 'background-image')).toBeNull();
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
    render(<RailEdge side={side} shown arrow onPress={onPress} />);

    fireEvent.click(screen.getByRole('button', { name: label }));

    expect(onPress).toHaveBeenCalledOnce();
  });

  it('stays out of the tab order', () => {
    render(<RailEdge side="end" shown arrow onPress={vi.fn()} />);

    expect(screen.getByRole('button').getAttribute('tabindex')).toBe('-1');
  });

  it('shows only for a pointer', () => {
    render(<RailEdge side="end" shown arrow={false} onPress={vi.fn()} />);

    expect(declared(screen.getByRole('button'), 'opacity')).toBe('0');
  });
});

describe('edgeWidth', () => {
  it('is a fraction of the row, so one number is not wrong at both sizes', () => {
    expect(edgeWidth(1920)).toBe(288);
    expect(edgeWidth(560)).toBe(88);
    expect(edgeWidth(1200)).toBeGreaterThan(edgeWidth(700));
  });

  it('never gets too thin to read as a fade, nor wide enough to eat the row', () => {
    expect(edgeWidth(200)).toBe(88);
    expect(edgeWidth(0)).toBe(88);
    expect(edgeWidth(4000)).toBe(300);
    for (const row of [560, 700, 1000, 1400, 1920]) {
      expect(edgeWidth(row) / row).toBeLessThan(0.2);
    }
  });
});
