// @vitest-environment jsdom
import type { ScoredReleaseView } from '@kromatv/client/requests';
import { fireEvent, screen } from '@testing-library/react';
import { Linking } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { scoredRelease } from './release.fixture';
import { ScoreBreakdown } from './release-breakdown.component';
import { onStage } from './stage.fixture';

type Line = ScoredReleaseView['breakdown'][number];

const format = (name: string, delta: number): Line => ({
  rule: 'format',
  code: 'format',
  note: name,
  delta,
  params: { format: name },
});

const explain = (fields: Partial<ScoredReleaseView>) =>
  onStage(<ScoreBreakdown release={scoredRelease(fields)} />);

describe('the score of a release', () => {
  it('lists the formats that weigh on it, the heaviest first', () => {
    const breakdown = [format('x265', 5), format('CAM', -500), format('VFF', 80)];

    explain({ breakdown });

    const names = screen.getAllByText(/^(x265|CAM|VFF)$/).map((line) => line.textContent);
    expect(names).toEqual(['CAM', 'VFF', 'x265']);
    expect(screen.getByText('-500')).toBeTruthy();
    expect(screen.getByText('+80')).toBeTruthy();
  });

  it('leaves out a format worth nothing', () => {
    explain({ breakdown: [format('WEB', 0)] });

    expect(screen.queryByText('WEB')).toBeNull();
    expect(screen.getByText('acq.noScoredFormat')).toBeTruthy();
  });

  it.each([
    ['+10', 10],
    ['-10', -10],
    ['0', 0],
  ])('adds up to %s', (total, score) => {
    explain({ score });

    expect(screen.getByText('acq.scoreTotal')).toBeTruthy();
    expect(screen.getByText(total)).toBeTruthy();
  });

  it('gives the reason of a refusal in place of a total', () => {
    explain({ score: null, rejected: 'too small', breakdown: [] });

    expect(screen.getByText('acq.refusedBy {"reason":"too small"}')).toBeTruthy();
    expect(screen.queryByText('acq.scoreTotal')).toBeNull();
    expect(screen.queryByText('acq.noScoredFormat')).toBeNull();
  });
});

describe('the details of a release', () => {
  it('say what ranked it besides its formats', () => {
    const quality = { rule: 'quality', note: '', delta: 0, params: { quality: 'webdl-1080p' } };

    explain({ breakdown: [{ code: 'quality', ...quality }] });

    expect(screen.getByText('acq.score.quality {"quality":"WEB-DL 1080p"}')).toBeTruthy();
  });

  it('say when it came out and who shares it', () => {
    explain({ publishedAt: '2026-01-02T00:00:00Z', seeders: null, leechers: 3 });

    expect(screen.getByText(/^acq\.publishedOn/)).toBeTruthy();
    expect(screen.getByText('acq.peers {"seeders":0,"leechers":3}')).toBeTruthy();
  });

  it('stay silent on what the indexer did not say', () => {
    explain({});

    expect(screen.queryByText(/^acq\.publishedOn/)).toBeNull();
    expect(screen.queryByText(/^acq\.peers/)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('link to its page on the tracker', () => {
    const opened = vi.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    explain({ detailsUrl: 'https://indexer.test/1' });

    fireEvent.click(screen.getByRole('link', { name: 'downloads.viewOnTracker' }));

    expect(opened).toHaveBeenCalledExactlyOnceWith('https://indexer.test/1');
  });
});
