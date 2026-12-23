// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onScreen } from '#ui/testing';
import { type StageFlash, StageFlashView } from './stage-flash.component';

const drawn = (flash: StageFlash | null) => onScreen(<StageFlashView flash={flash} lift={40} />);

function glyphOf(flash: StageFlash) {
  const { container, unmount } = render(drawn(flash));
  const glyph = container.querySelector('svg')?.innerHTML;
  unmount();
  return glyph;
}

const speakerAt = (level: number) => glyphOf({ kind: 'volume', level });

afterEach(() => {
  vi.useRealTimers();
});

describe('the echo of a seek', () => {
  it('counts in seconds under a minute, and as a timecode past it', () => {
    const { rerender } = render(drawn({ kind: 'seek', dir: 1, deltaSec: 59 }));
    expect(screen.getByText('59 s')).toBeTruthy();

    rerender(drawn({ kind: 'seek', dir: -1, deltaSec: -90 }));

    expect(screen.getByText('1:30')).toBeTruthy();
  });

  it('points the way the film went, or the way of the press before it has moved', () => {
    const back = glyphOf({ kind: 'seek', dir: -1, deltaSec: -10 });
    const forward = glyphOf({ kind: 'seek', dir: 1, deltaSec: 10 });

    expect(back).not.toBe(forward);
    expect(glyphOf({ kind: 'seek', dir: 1, deltaSec: -10 })).toBe(back);
    expect(glyphOf({ kind: 'seek', dir: -1, deltaSec: 0 })).toBe(back);
    expect(glyphOf({ kind: 'seek', dir: 1, deltaSec: 0 })).toBe(forward);
  });

  it('says how fast a held key runs, once it runs faster than one press', () => {
    const { rerender } = render(drawn({ kind: 'seek', dir: 1, deltaSec: 10, rate: 1 }));
    expect(screen.queryByText('×1')).toBeNull();

    rerender(drawn({ kind: 'seek', dir: 1, deltaSec: 10, rate: 4 }));

    expect(screen.getByText('×4')).toBeTruthy();
  });
});

describe('the echo of a volume key', () => {
  it('says the level as a percentage', () => {
    render(drawn({ kind: 'volume', level: 0.35 }));

    expect(screen.getByText(/35/)).toBeTruthy();
  });

  it('draws a silent, a low and a loud speaker', () => {
    expect(new Set([speakerAt(0), speakerAt(0.2), speakerAt(0.8)]).size).toBe(3);
    expect(speakerAt(0.49)).toBe(speakerAt(0.01));
    expect(speakerAt(0.5)).toBe(speakerAt(1));
  });
});

describe('the echo once the key is let go', () => {
  it('keeps the last words while it fades, then leaves', () => {
    vi.useFakeTimers();
    const { rerender } = render(drawn({ kind: 'seek', dir: 1, deltaSec: 10 }));

    rerender(drawn(null));
    expect(screen.getByText('10 s')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(screen.queryByText('10 s')).toBeNull();
  });

  it('draws nothing before the first key', () => {
    render(drawn(null));

    expect(screen.queryByText(/./)).toBeNull();
  });
});
