// @vitest-environment jsdom

import type { SeasonFeed } from '@kromatv/app';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useFeedSkip } from './feed-skip.hook';

const feedOf = ({ isWhole = false } = {}) => ({
  drawn: [1],
  isWhole,
  goOn: vi.fn<() => void>(),
  pick: vi.fn(),
});

const skipping = (feed: SeasonFeed<number> | null) =>
  renderHook(() => useFeedSkip(feed)).result.current;

describe('a long list of episodes', () => {
  it('goes on with the next season as its end comes near', () => {
    const feed = feedOf();
    const { onNearEnd } = skipping(feed);

    onNearEnd?.();

    expect(feed.goOn).toHaveBeenCalledOnce();
  });

  it('holds the next season back once, on the way past it', () => {
    const feed = feedOf();
    const { onSkip, onNearEnd } = skipping(feed);

    onSkip();
    onNearEnd?.();
    const passed = feed.goOn.mock.calls.length;
    onNearEnd?.();

    expect([passed, feed.goOn.mock.calls.length]).toEqual([0, 1]);
  });

  it('asks for nothing more once whole, or where there is no list', () => {
    expect(skipping(feedOf({ isWhole: true })).onNearEnd).toBeUndefined();
    expect(skipping(null).onNearEnd).toBeUndefined();
  });
});
