// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CandidateRow } from './candidate-row.component';
import { aCandidate } from './manual-grab.fixture';
import { mount, press } from './module-stage.fixture';
import type { MatchCandidateView } from './schemas';

function row(candidate: Partial<MatchCandidateView> = {}, { current = false, busy = false } = {}) {
  const onPick = vi.fn();
  mount(
    <CandidateRow
      candidate={aCandidate(candidate)}
      current={current}
      busy={busy}
      onPick={onPick}
    />,
  );
  return onPick;
}

afterEach(cleanup);

describe('a title a download could be for', () => {
  it('shows what the provider knows of it', () => {
    row({ overview: 'A desert planet.', posterUrl: 'http://kroma.test/dune.jpg' });

    expect(screen.getByText('Dune (2021)')).toBeTruthy();
    expect(screen.getByText('A desert planet.')).toBeTruthy();
    expect(document.querySelector('img')?.getAttribute('src')).toBe('http://kroma.test/dune.jpg');
  });

  it('is only its name when the provider knows no more', () => {
    row({ year: null });

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });

  it.each([
    [0.55, '55%'],
    [0.546, '55%'],
    [0.35, '35%'],
    [0, '0%'],
  ])('says how close a score of %d is, as %s', (score, percent) => {
    row({ score });

    expect(screen.getByText(percent)).toBeTruthy();
  });

  it('gives a sure, a likely and a doubtful match each its own colour', () => {
    const [sure, stillSure, likely, stillLikely, doubtful] = [0.9, 0.55, 0.54, 0.35, 0.34].map(
      (score) => {
        cleanup();
        row({ score });
        return screen.getByText(`${Math.round(score * 100)}%`).className;
      },
    );

    expect(stillSure).toBe(sure);
    expect(stillLikely).toBe(likely);
    expect(new Set([sure, likely, doubtful]).size).toBe(3);
  });

  it('says when it is the one the download has', () => {
    row({}, { current: true });

    expect(screen.getByText('downloads.linkCurrent')).toBeTruthy();
  });

  it('is picked by its button, unless another pick is under way', async () => {
    const onPick = row();
    await press('downloads.linkPick');
    cleanup();
    const onPickWhileBusy = row({}, { busy: true });
    await press('downloads.linkPick');

    expect(onPick).toHaveBeenCalledOnce();
    expect(onPickWhileBusy).not.toHaveBeenCalled();
  });
});
