// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { SeekRoute } from '#web/features/playback/video-engine';
import { type RoomTransport, WebRoomPlayer } from '#web/features/playback/web-room-player';

interface Shape {
  readyState?: number;
  seeking?: boolean;
}

function element({ readyState = 4, seeking = false }: Shape = {}) {
  const el = document.createElement('video');
  const now = { readyState, seeking };
  Object.defineProperty(el, 'readyState', { get: () => now.readyState });
  Object.defineProperty(el, 'seeking', { get: () => now.seeking });
  document.body.append(el);
  const settle = (type: string) => {
    now.readyState = 4;
    now.seeking = false;
    el.dispatchEvent(new Event(type));
  };
  return { el, settle };
}

function driven(route: SeekRoute = 'inPlace', first: HTMLVideoElement | null = element().el) {
  const current = { video: first };
  const transport = {
    video: vi.fn(() => current.video),
    getPosition: vi.fn(() => 42.5),
    play: vi.fn(),
    pause: vi.fn(),
    seekTo: vi.fn((): SeekRoute => route),
  } satisfies RoomTransport;
  const player = new WebRoomPlayer();
  player.drive(transport);
  return { player, transport, current };
}

async function settles(seek: Promise<void>): Promise<boolean> {
  const seen = { done: false };
  void seek.then(() => {
    seen.done = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  return seen.done;
}

describe('WebRoomPlayer', () => {
  it('reads the position of the player in milliseconds', () => {
    const { player } = driven();

    expect(player.positionMs()).toBe(42_500);
  });

  it('plays through the transport the controls use', () => {
    const { player, transport } = driven();

    player.play();

    expect(transport.play).toHaveBeenCalledOnce();
    expect(transport.pause).not.toHaveBeenCalled();
  });

  it('pauses through the transport the controls use', () => {
    const { player, transport } = driven();

    player.pause();

    expect(transport.pause).toHaveBeenCalledOnce();
    expect(transport.play).not.toHaveBeenCalled();
  });

  it('stands still at the start until a player drives it', async () => {
    const player = new WebRoomPlayer();

    player.play();
    player.pause();
    player.setRate(1.05);

    expect(player.positionMs()).toBe(0);
    expect(await settles(player.seek(1000))).toBe(true);
  });

  it('seeks the player in seconds', async () => {
    const { player, transport } = driven();

    await player.seek(83_250);

    expect(transport.seekTo).toHaveBeenCalledWith(83.25);
  });

  it('settles at once when the element can already play at the spot', async () => {
    const { player } = driven();

    const done = await settles(player.seek(1000));

    expect(done).toBe(true);
  });

  it('settles at once when there is no element to seek', async () => {
    const { player } = driven('none', null);

    const done = await settles(player.seek(1000));

    expect(done).toBe(true);
  });

  it('settles at once when the player had nothing to move', async () => {
    const { player } = driven('none', element({ readyState: 0 }).el);

    const done = await settles(player.seek(1000));

    expect(done).toBe(true);
  });

  it.each(['loadeddata', 'canplay', 'seeked', 'playing'])(
    'waits for the element to say %s at the new spot',
    async (type) => {
      const video = element({ readyState: 1, seeking: true });
      const { player } = driven('inPlace', video.el);
      const seek = player.seek(1000);
      const before = await settles(seek);

      video.settle(type);

      expect(before).toBe(false);
      expect(await settles(seek)).toBe(true);
    },
  );

  it('keeps waiting while the element is still seeking', async () => {
    const video = element({ seeking: true });
    const { player } = driven('inPlace', video.el);
    const seek = player.seek(1000);

    video.el.dispatchEvent(new Event('canplay'));

    expect(await settles(seek)).toBe(false);
  });

  it('keeps waiting while the element has nothing ahead to play', async () => {
    const video = element({ readyState: 2 });
    const { player } = driven('inPlace', video.el);
    const seek = player.seek(1000);

    video.el.dispatchEvent(new Event('canplay'));

    expect(await settles(seek)).toBe(false);
  });

  it('settles once the element has the frames ahead it needs', async () => {
    const video = element({ readyState: 3 });
    const { player } = driven('inPlace', video.el);

    const done = await settles(player.seek(1000));

    expect(done).toBe(true);
  });

  it('waits for the element a re-anchored stream mounts, not the one it replaces', async () => {
    const { player, current } = driven('reanchor');
    const seek = player.seek(600_000);
    const before = await settles(seek);
    const next = element({ readyState: 1 });
    current.video = next.el;

    next.settle('canplay');

    expect(before).toBe(false);
    expect(await settles(seek)).toBe(true);
  });

  it('keeps waiting while a re-anchored stream has not mounted its element yet', async () => {
    const { player, current } = driven('reanchor');
    const seek = player.seek(600_000);
    current.video = null;

    document.dispatchEvent(new Event('canplay'));

    expect(await settles(seek)).toBe(false);
  });

  it('keeps waiting for a slow element until twenty seconds pass', async () => {
    vi.useFakeTimers();
    const { player } = driven('inPlace', element({ readyState: 0 }).el);
    const seek = player.seek(1000);

    await vi.advanceTimersByTimeAsync(19_999);

    expect(await settles(seek)).toBe(false);
  });

  it('gives up waiting after twenty seconds', async () => {
    vi.useFakeTimers();
    const { player } = driven('inPlace', element({ readyState: 0 }).el);
    const seek = player.seek(1000);

    await vi.advanceTimersByTimeAsync(20_000);

    expect(await settles(seek)).toBe(true);
  });

  it('stops listening once the seek settles', async () => {
    const video = element({ readyState: 1 });
    const { player, transport } = driven('inPlace', video.el);
    const seek = player.seek(1000);
    video.settle('canplay');
    await seek;
    const looks = transport.video.mock.calls.length;

    video.el.dispatchEvent(new Event('canplay'));

    expect(transport.video).toHaveBeenCalledTimes(looks);
  });

  it('changes the speed of the element and keeps its pitch', () => {
    const video = element();
    video.el.preservesPitch = false;
    const { player } = driven('inPlace', video.el);

    player.setRate(0.95);

    expect(video.el.playbackRate).toBe(0.95);
    expect(video.el.preservesPitch).toBe(true);
  });

  it('can always change speed', () => {
    const { player } = driven();

    expect(player.canChangeRate()).toBe(true);
  });
});
