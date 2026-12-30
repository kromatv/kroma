import { fakeClient } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeListeners, movie } from '#tv/shared/playback/engine.fixture';
import { ExpoVideoEngine } from './expo-video-engine';
import { players } from './expo-video.fixture';

const rn = vi.hoisted(() => ({ os: 'windows' }));

vi.mock('expo-video', async () => {
  const { fakeCreateVideoPlayer } = await import('./expo-video.fixture');
  return { createVideoPlayer: fakeCreateVideoPlayer };
});

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return rn.os;
    },
  },
}));

function openOn(os: string): ExpoVideoEngine {
  rn.os = os;
  return new ExpoVideoEngine({
    client: fakeClient({
      media: { streamUrl: () => 'stream', artwork: { resolve: () => 'http://kroma.test/p.webp' } },
    }),
    item: { ...movie('vid1'), title: 'Sintel', showTitle: null, metadata: null },
    durationSec: 360,
    initialRendition: 0,
    startSec: 0,
    direct: true,
    listeners: fakeListeners(),
  });
}

beforeEach(() => {
  players.length = 0;
});

describe("ExpoVideoEngine and the system's panel", () => {
  it('gives a computer the title and the poster to show', () => {
    openOn('windows');

    const [player] = players;
    expect(player?.showNowPlayingNotification).toBe(true);
    expect(player?.panel).toEqual({ title: 'Sintel', artwork: 'http://kroma.test/p.webp' });
  });

  it('keeps out of the way of a television and its remote', () => {
    openOn('ios');

    const [player] = players;
    expect(player?.showNowPlayingNotification).toBe(false);
    expect(player?.panel).toBeUndefined();
  });
});
