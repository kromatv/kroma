// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import { I18nProvider } from '#ui/services/i18n';
import { writtenSize } from '#ui/testing';
import { StageOverlay, type StageOverlayProps } from './stage-overlay.component';

const drawn = (props: StageOverlayProps) => (
  <I18nProvider locale="en">
    <StageOverlay {...props} />
  </I18nProvider>
);

const overlay = (props: StageOverlayProps) => render(drawn(props));

function pass(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the stage while it waits', () => {
  it('keeps the picture clear for a moment, so a seek inside the buffer does not flash', () => {
    overlay({ waiting: true });
    expect(screen.queryByRole('progressbar')).toBeNull();

    pass(250);

    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('never writes the wait across the picture, however long it lasts', () => {
    overlay({ waiting: true, reason: 'buffering' });

    pass(10_000);

    expect(screen.queryByText('Buffering…')).toBeNull();
  });

  it('names the wait to assistive tech', () => {
    overlay({ waiting: true, reason: 'buffering' });

    pass(250);

    expect(screen.getByLabelText('Buffering…')).toBeTruthy();
  });

  it('calls it plain loading where the engine cannot tell why', () => {
    overlay({ waiting: true });

    pass(250);

    expect(screen.getByLabelText('Loading…')).toBeTruthy();
  });

  it('takes the spinner down with the wait, and waits again before the next one', () => {
    const { rerender } = overlay({ waiting: true });
    pass(250);

    rerender(drawn({ waiting: false }));
    expect(screen.queryByRole('progressbar')).toBeNull();
    rerender(drawn({ waiting: true }));

    expect(screen.queryByRole('progressbar')).toBeNull();
    pass(250);
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('puts the failure up instead of a spinner', () => {
    overlay({ waiting: true, error: 'The server refused this stream' });

    pass(3000);

    expect(screen.getByText('The server refused this stream')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('writes the failure for a sofa on a television and for the hand everywhere else', () => {
    const failure = 'The server refused this stream';

    overlay({ error: failure });
    const near = writtenSize(screen.getByText(failure));
    cleanup();
    render(
      <KitProvider config={{ formFactor: 'tv', remote: true }}>
        {drawn({ error: failure })}
      </KitProvider>,
    );

    expect([near, writtenSize(screen.getByText(failure))]).toEqual([20, 38]);
  });
});
