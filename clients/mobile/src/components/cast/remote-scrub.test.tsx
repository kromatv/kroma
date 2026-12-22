// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const cast = vi.hoisted(() => ({ at: 0 }));

interface BarProps {
  cur: number;
  dur: number;
  buffered: number;
  onSeek: (seconds: number) => void;
}

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCastPosition: () => cast.at,
}));
vi.mock('#mobile/player/scrub-bar.component', () => ({
  ScrubBar: ({ cur, dur, buffered, onSeek }: Readonly<BarProps>) => (
    <button type="button" onClick={() => onSeek(12.3456)}>
      {[cur, dur, buffered].join(' ')}
    </button>
  ),
}));

const { RemoteScrub } = await import('./remote-scrub.component');

afterEach(cleanup);

describe('RemoteScrub', () => {
  it("draws the television's playhead, the time gone and the time left", () => {
    cast.at = 90_000;

    render(<RemoteScrub durationMs={600_000} bufferedMs={120_000} onSeek={vi.fn()} />);

    expect(screen.getByRole('button').textContent).toBe('90 600 120');
    expect(screen.getByText('1:30')).toBeTruthy();
    expect(screen.getByText('-8:30')).toBeTruthy();
  });

  it('counts nothing left past the end', () => {
    cast.at = 700_000;

    render(<RemoteScrub durationMs={600_000} bufferedMs={0} onSeek={vi.fn()} />);

    expect(screen.getByText('-0:00')).toBeTruthy();
  });

  it('says nothing of the time left while the length is unknown', () => {
    cast.at = 0;

    render(<RemoteScrub durationMs={0} bufferedMs={0} onSeek={vi.fn()} />);

    expect(screen.queryByText(/^-/)).toBeNull();
  });

  it('seeks in whole milliseconds', () => {
    const onSeek = vi.fn();
    render(<RemoteScrub durationMs={600_000} bufferedMs={0} onSeek={onSeek} />);

    fireEvent.click(screen.getByRole('button'));

    expect(onSeek).toHaveBeenCalledExactlyOnceWith(12_346);
  });
});
