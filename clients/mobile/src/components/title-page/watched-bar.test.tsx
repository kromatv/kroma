// @vitest-environment jsdom

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { episode } from '#mobile/lib/offline/catalogue.fixture';
import { WatchedBar } from './watched-bar.component';

const EPISODE = episode('s1', 1, 1);

const at = (positionMs: number, durationMs: number | null = null) => ({
  itemId: EPISODE.id,
  positionMs,
  durationMs,
  updatedAt: '2026-12-19',
});

const drawn = (progress: ReturnType<typeof at> | undefined, item = EPISODE) =>
  render(<WatchedBar item={item} progress={progress} />).container.innerHTML;

describe('how much of an episode was watched', () => {
  it('is measured against its own length when the saved position has none', () => {
    expect(drawn(at(600_000))).toContain('width: 25%');
  });

  it('is measured against the length the position was saved with', () => {
    expect(drawn(at(600_000, 1_200_000))).toContain('width: 50%');
  });

  it('never runs past the end', () => {
    expect(drawn(at(9_000_000))).toContain('width: 100%');
  });

  it('draws nothing for an episode not started, or of unknown length', () => {
    expect(drawn(undefined)).toBe('');
    expect(drawn(at(0))).toBe('');
    expect(drawn(at(600_000), { ...EPISODE, durationMs: null })).toBe('');
  });
});
