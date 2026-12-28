import { fakeClient } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeListeners, movie } from '#tv/shared/playback/engine.fixture';
import { ExpoVideoEngine } from './expo-video-engine';
import { type FakeVideoPlayer, players } from './expo-video.fixture';

const rn = vi.hoisted(() => ({ os: 'android' }));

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

function engineOn(): { engine: ExpoVideoEngine; player: FakeVideoPlayer } {
  const engine = new ExpoVideoEngine({
    client: fakeClient({ media: { hlsMasterUrl: () => 'master', streamUrl: () => 'stream' } }),
    item: movie('vid1'),
    durationSec: 360,
    initialRendition: 0,
    startSec: 0,
    direct: false,
    listeners: fakeListeners(),
  });
  const player = players.at(-1);
  if (!player) {
    throw new Error('expected the engine to have opened a player');
  }
  return { engine, player };
}

beforeEach(() => {
  players.length = 0;
  rn.os = 'android';
});

describe('ExpoVideoEngine rate', () => {
  it('opens a player that keeps the pitch at every speed', () => {
    const { player } = engineOn();

    expect(player.preservesPitch).toBe(true);
  });

  it('can change its rate on an Android television', () => {
    const { engine } = engineOn();

    expect(engine.canChangeRate()).toBe(true);
  });

  it('cannot change its rate on a Samsung television', () => {
    rn.os = 'tizen';
    const { engine } = engineOn();

    expect(engine.canChangeRate()).toBe(false);
  });

  it('plays at the normal rate until told otherwise', () => {
    const { player } = engineOn();
    player.playbackRate = 0.5;

    player.emit('playingChange', { isPlaying: true });

    expect(player.playbackRate).toBe(1);
  });

  it('plays at the rate it is given while playing', () => {
    const { engine, player } = engineOn();
    player.emit('playingChange', { isPlaying: true });

    engine.setRate(1.05);

    expect(player.playbackRate).toBe(1.05);
  });

  it('holds a rate given while paused', () => {
    const { engine, player } = engineOn();
    engine.pause();

    engine.setRate(1.05);

    expect(player.playbackRate).toBe(1);
  });

  it('takes the held rate once it plays', () => {
    const { engine, player } = engineOn();
    engine.pause();
    engine.setRate(1.05);

    player.emit('playingChange', { isPlaying: true });

    expect(player.playbackRate).toBe(1.05);
  });

  it('plays as loud as it is told, on this player and on the one that takes over', () => {
    const { engine, player } = engineOn();

    engine.setGain(0.4);
    player.replaceThrows = true;
    engine.restart(20);

    expect(player.volume).toBe(0.4);
    expect(players.map(({ volume }) => volume)).toEqual([0.4, 0.4]);
  });

  it('leaves a player it let go of as loud as it was', () => {
    const { engine, player } = engineOn();
    engine.destroy();

    engine.setGain(0.4);

    expect(player.volume).toBe(1);
  });

  it('leaves a Samsung player at its normal rate', () => {
    rn.os = 'tizen';
    const { engine, player } = engineOn();
    player.emit('playingChange', { isPlaying: true });

    engine.setRate(1.05);

    expect(player.playbackRate).toBe(1);
  });
});
