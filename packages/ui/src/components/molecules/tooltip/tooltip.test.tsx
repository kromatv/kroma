// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { Kbd } from '#ui/components/atoms/kbd';
import { DirectionRoot } from '#ui/lib/direction-root.component';
import type { AnchorSide } from '#ui/lib/place-beside';
import { Tooltip } from './tooltip.component';

const SHOW_DELAY_MS = 300;

function hoverOn(element: Element | null) {
  if (!element) {
    throw new Error('nothing to hover');
  }
  fireEvent.mouseEnter(element);
}

function hoverAt(top: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 100,
    y: top,
    left: 100,
    right: 140,
    top,
    bottom: top + 40,
    width: 40,
    height: 40,
    toJSON: () => ({}),
  });
  render(
    <Tooltip label="Quick access">
      <button type="button">open</button>
    </Tooltip>,
  );
  hoverOn(screen.getByRole('button').parentElement);
  act(() => {
    vi.advanceTimersByTime(SHOW_DELAY_MS);
  });
  return screen.getByRole('tooltip');
}

function showBeside(side: AnchorSide, wrap: (node: ReactNode) => ReactNode = (node) => node) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(100, 200, 40, 40),
  );
  render(
    wrap(
      <Tooltip label="Add to library" side={side}>
        <button type="button">open</button>
      </Tooltip>,
    ),
  );
  hoverOn(screen.getByRole('button').parentElement);
  act(() => {
    vi.advanceTimersByTime(SHOW_DELAY_MS);
  });
  return screen.getByRole('tooltip');
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Tooltip', () => {
  it('sits over its child when there is room above it', () => {
    const tip = hoverAt(200);

    expect(tip.style.top).toBe('192px');
  });

  it('drops under a child at the top of the window, where it would be cut off', () => {
    const tip = hoverAt(24);

    expect(tip.style.top).toBe('72px');
    expect(tip.style.transform).toBe('translateX(-50%)');
  });

  it('sits under its child when asked to', () => {
    const tip = showBeside('bottom');

    expect([tip.style.top, tip.style.transform]).toEqual(['248px', 'translateX(-50%)']);
  });

  it('sits before its child at the start, after it at the end', () => {
    const start = showBeside('start');
    const startAt = [start.style.left, start.style.transform];
    cleanup();
    const end = showBeside('end');

    expect(startAt).toEqual(['92px', 'translate(-100%, -50%)']);
    expect([end.style.left, end.style.top]).toEqual(['148px', '220px']);
  });

  it('reads the start on the right in a right-to-left language', () => {
    const tip = showBeside('start', (node) => <DirectionRoot locale="ar">{node}</DirectionRoot>);

    expect(tip.style.left).toBe('148px');
  });

  it('draws the shortcut after its label', () => {
    render(
      <Tooltip label="Save Changes" shortcut={<Kbd>S</Kbd>}>
        <button type="button">save</button>
      </Tooltip>,
    );

    hoverOn(screen.getByRole('button').parentElement);
    act(() => {
      vi.advanceTimersByTime(SHOW_DELAY_MS);
    });

    expect(screen.getByRole('tooltip').textContent).toBe('Save ChangesS');
  });

  it('shows over a disabled control, which a pointer still rests on', () => {
    render(
      <Tooltip label="This feature is currently unavailable">
        <Button variant="outline" label="Disabled" disabled />
      </Tooltip>,
    );

    hoverOn(screen.getByText('Disabled').closest('[data-hoverable]'));
    act(() => {
      vi.advanceTimersByTime(SHOW_DELAY_MS);
    });

    expect(screen.getByRole('tooltip').textContent).toBe('This feature is currently unavailable');
  });
});
