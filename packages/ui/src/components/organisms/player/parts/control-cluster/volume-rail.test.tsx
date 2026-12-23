// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import { layout, measuring, onScreen } from '#ui/testing';
import { handOn } from '../track-hand.fixture';
import { VolumeControl } from './volume-control.component';

const RAIL = 100;

function pill({ volume = 0.5, max = 1, muted = false } = {}) {
  const onVolume = vi.fn();
  const onNudge = vi.fn();
  const onToggle = vi.fn();
  const view = render(
    onScreen(
      <VolumeControl
        muted={muted}
        volume={volume}
        max={max}
        px={scaler(1)}
        onFocus={vi.fn()}
        onBlur={vi.fn()}
        onToggle={onToggle}
        onVolume={onVolume}
        onNudge={onNudge}
        label="Volume"
        muteLabel="Mute"
      />,
      { remote: true },
    ),
  );
  const rail = measuring(view.container);
  return { ...view, rail, hand: handOn(screen.getByRole('slider')), onVolume, onNudge, onToggle };
}

function laidOut(over: Parameters<typeof pill>[0] = {}) {
  const shown = pill(over);
  layout(shown.rail, { width: RAIL });
  return shown;
}

const fills = (rail: Element) =>
  [...rail.querySelectorAll<HTMLElement>('div')].map((part) => part.style);

const selectable = () => document.documentElement.style.userSelect !== 'none';

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('a drag along the volume rail', () => {
  it('sets the level under the finger as it lands and as it moves', () => {
    const { hand, onVolume } = laidOut();

    hand.press(20);
    hand.move(75);

    expect(onVolume).toHaveBeenNthCalledWith(1, 0.2);
    expect(onVolume).toHaveBeenLastCalledWith(0.75);
  });

  it('stops at silence and at the loudest', () => {
    const { hand, onVolume } = laidOut({ max: 2 });
    hand.press(50);

    hand.move(400);
    hand.move(-50);

    expect(onVolume).toHaveBeenNthCalledWith(2, 2);
    expect(onVolume).toHaveBeenLastCalledWith(0);
  });

  it('changes nothing before the rail has a width', () => {
    const { hand, onVolume } = pill();

    hand.press(20);

    expect(onVolume).not.toHaveBeenCalled();
  });

  it('keeps the page from selecting text until the finger lifts', () => {
    const { hand } = laidOut();

    hand.press(20);
    const during = selectable();
    hand.lift(20);

    expect(during).toBe(false);
    expect(selectable()).toBe(true);
  });

  it('gives text selection back when the gesture is taken over or the pill goes away', () => {
    const taken = laidOut();
    taken.hand.press(20);
    taken.hand.interrupt();
    const afterInterrupt = selectable();
    taken.hand.press(20);

    taken.unmount();

    expect(afterInterrupt).toBe(true);
    expect(selectable()).toBe(true);
  });
});

describe('the volume pill under the remote', () => {
  it('turns the sound up and down on ▲ and ▼', () => {
    const { onNudge } = laidOut();
    press('ArrowDown');
    onNudge.mockClear();

    press('ArrowUp');
    press('ArrowDown');

    expect(onNudge.mock.calls).toEqual([[1], [-1]]);
  });

  it('leaves ◀ and ▶ to the row', () => {
    const { onNudge } = laidOut();
    press('ArrowDown');
    onNudge.mockClear();

    press('ArrowRight');

    expect(onNudge).not.toHaveBeenCalled();
  });
});

describe('the level drawn on the rail', () => {
  it('fills the rail as far as the level reaches', () => {
    const { rail } = laidOut({ volume: 0.4 });

    expect(fills(rail).map(({ width }) => width)).toContain('40%');
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('40');
  });

  it('reads as empty while the sound is muted', () => {
    const { rail } = laidOut({ volume: 0.4, muted: true });

    expect(fills(rail).map(({ width }) => width)).toContain('0%');
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('0');
  });

  it('marks where the plain level ends on a rail that can boost', () => {
    const { rail } = laidOut({ volume: 0.5, max: 2 });

    expect(fills(rail).filter(({ left }) => left === '50%')).toHaveLength(1);
  });

  it('draws the boost apart, from the plain level to the thumb', () => {
    const { rail } = laidOut({ volume: 1.5, max: 2 });

    const boost = fills(rail).find(({ width }) => width === '25%');

    expect(boost?.left).toBe('50%');
  });
});
