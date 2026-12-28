import { I18nProvider } from '@kromatv/ui';
import { act, render, screen } from '@testing-library/react';
import { Activity } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useClock, useEndsAt } from './use-clock.hook';

const HOUR_MS = 3_600_000;

function Times() {
  return <p>{`${useClock()} ${useEndsAt(HOUR_MS)}`}</p>;
}

function screenIn(mode: 'visible' | 'hidden') {
  return (
    <I18nProvider locale="fr">
      <Activity mode={mode}>
        <Times />
      </Activity>
    </I18nProvider>
  );
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 0, 2, 20, 15) });
});

describe('the time on a TV screen', () => {
  it('follows the minutes', () => {
    render(screenIn('visible'));
    expect(screen.getByText('20:15 21h15')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText('20:16 21h16')).toBeTruthy();
  });

  it('is right as soon as a film gives the screen back', () => {
    const { rerender } = render(screenIn('visible'));
    rerender(screenIn('hidden'));
    act(() => {
      vi.advanceTimersByTime(2 * HOUR_MS);
    });

    rerender(screenIn('visible'));

    expect(screen.getByText('22:15 23h15')).toBeTruthy();
  });
});
