// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DayStrip } from '#status/components/day-strip.component';
import { daysOf } from '#status/lib/days';
import type { Lang } from '#status/lib/words';
import { NOON, renderIn, serviceSeen } from '#status/test-support';

const MIDNIGHT = NOON - 12 * 3600;

const service = serviceSeen({
  downs: [
    { from: MIDNIGHT - 3 * 3600, to: MIDNIGHT - 3600 },
    { from: MIDNIGHT + 3600, to: MIDNIGHT + 3600 + 300 },
    { from: MIDNIGHT - 30 * 3600, to: MIDNIGHT - 30 * 3600 + 1200 },
  ],
});

function strip(lang: Lang = 'en') {
  renderIn(lang, <DayStrip name="Relay" days={daysOf(service, NOON)} summary="Up all along" />);
  return screen.getByRole('slider');
}

describe('DayStrip', () => {
  it('says the summary until the reader points at a day, and again once they leave', () => {
    const slider = strip();
    const [first] = slider.children;
    if (!first) {
      throw new Error('no days');
    }

    expect(screen.getByText('Up all along')).toBeTruthy();

    fireEvent.pointerEnter(first);

    expect(screen.queryByText('Up all along')).toBeNull();
    expect(screen.getByText('September 25, 2026: not watched')).toBeTruthy();

    fireEvent.pointerLeave(slider);

    expect(screen.getByText('Up all along')).toBeTruthy();
  });

  it('starts at today for the keyboard and moves a day with each arrow', () => {
    const slider = strip();

    fireEvent.focus(slider);

    expect(screen.getByText('December 23, 2026: down for 5 min')).toBeTruthy();

    fireEvent.keyDown(slider, { key: 'ArrowLeft' });

    expect(slider.getAttribute('aria-valuetext')).toBe('December 22, 2026: down for 2 hr');
    expect(slider.getAttribute('aria-valuenow')).toBe('88');

    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: 'ArrowUp' });

    expect(slider.getAttribute('aria-valuenow')).toBe('89');

    fireEvent.blur(slider);

    expect(screen.getByText('Up all along')).toBeTruthy();
  });

  it('can be reached with the keyboard and says how many days there are', () => {
    const slider = strip();

    expect(slider.tabIndex).toBe(0);
    expect(slider.getAttribute('aria-valuemin')).toBe('0');
    expect(slider.getAttribute('aria-valuemax')).toBe('89');
  });

  it('lifts the day the reader points at, keeps it on a press, and says it louder', () => {
    const slider = strip();
    const [first, second] = slider.children;
    if (!first || !second) {
      throw new Error('no days');
    }

    expect(screen.getByText('Up all along').className).not.toContain('font-semibold');

    fireEvent.pointerEnter(first);
    fireEvent.focus(slider);

    expect(first.innerHTML).toContain('-translate-y-0.5');
    expect(second.innerHTML).not.toContain('-translate-y-0.5');
    expect(screen.getByText('September 25, 2026: not watched').className).toContain(
      'font-semibold',
    );
  });

  it('goes back in time with the right arrow where the page reads from the right', () => {
    const slider = strip('ar');

    fireEvent.keyDown(slider, { key: 'ArrowRight' });

    expect(slider.getAttribute('aria-valuenow')).toBe('88');
  });

  it('stops at the first day', () => {
    const slider = strip();

    for (const _ of slider.children) {
      fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    }

    expect(slider.getAttribute('aria-valuenow')).toBe('0');
  });

  it('draws an outage higher the longer it was, and a day nobody watched plain', () => {
    const bars = [...strip().children].map((day) => day.innerHTML);

    expect(bars.at(-1)).toContain('h-1/3');
    expect(bars.at(-3)).toContain('h-2/3');
    expect(bars.at(-2)).toContain('h-full');
    expect(bars.at(-2)).not.toContain('#5FBF8F');
    expect(bars.at(-4)).toContain('#5FBF8F');
    expect(bars.at(-4)).not.toContain('#F2685C');
    expect(bars[0]).toContain('bg-white/12');
  });
});
