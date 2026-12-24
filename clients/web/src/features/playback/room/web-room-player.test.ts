// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SeekRoute } from '#web/features/playback/engine/video-engine';
import { type RoomTransport, WebRoomPlayer } from '#web/features/playback/room/web-room-player';

interface Shape {
  readyState?: number;
  seeking?: boolean;
  paused?: boolean;
  ended?: boolean;
}

function element({ readyState = 4, seeking = false, paused = true, ended = false }: Shape = {}) {
  const el = document.createElement('video');
  const now = { readyState, seeking, paused, ended };
  for (const key of ['readyState', 'seeking', 'paused', 'ended'] as const) {
    Object.defineProperty(el, key, { get: () => now[key] });
  }
  document.body.append(el);
  const settle = (type: string) => {
    now.readyState = 4;
    now.seeking = false;
    el.dispatchEvent(new Event(type));
  };
  return { el, settle, now };
}

function driven(route: SeekRoute = 'inPlace', first: HTMLVideoElement | null = element().el) {
  const current = { video: first };
  const transport = {
    video: vi.fn(() => current.video),
    getPosition: vi.fn(() => 42.5),
    dur: 120,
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

  it('knows where the title ends in milliseconds once the player does', () => {
    const { player, transport } = driven();
    const unknown = new WebRoomPlayer();

    player.drive({ ...transport, dur: 0 });
    const before = player.endMs();
    player.drive(transport);

    expect([unknown.endMs(), before, player.endMs()]).toEqual([null, null, 120_000]);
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

  it('plays again once the element can play, when a load cut its first play short', async () => {
    const video = element({ readyState: 0 });
    const { player, transport } = driven('inPlace', video.el);

    player.play();
    video.settle('canplay');
    await settles(Promise.resolve());

    expect(transport.play).toHaveBeenCalledTimes(2);
  });

  it('leaves a playing element alone once it can play', async () => {
    const video = element({ readyState: 0, paused: false });
    const { player, transport } = driven('inPlace', video.el);

    player.play();
    video.settle('canplay');
    await settles(Promise.resolve());

    expect(transport.play).toHaveBeenCalledOnce();
  });

  it('does not play again once the room paused', async () => {
    const video = element({ readyState: 0 });
    const { player, transport } = driven('inPlace', video.el);

    player.play();
    player.pause();
    video.settle('canplay');
    await settles(Promise.resolve());

    expect(transport.play).toHaveBeenCalledOnce();
  });

  it('plays the element a re-anchored seek mounted while the room plays', async () => {
    const { player, transport, current } = driven('reanchor');
    player.play();
    await settles(Promise.resolve());
    transport.play.mockClear();
    const seek = player.seek(600_000);
    const next = element({ readyState: 1 });
    current.video = next.el;

    next.settle('canplay');
    await seek;

    expect(transport.play).toHaveBeenCalledOnce();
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

function tab({ hidden, pip = null }: { hidden: boolean; pip?: Element | null }) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(document, 'pictureInPictureElement', {
    configurable: true,
    get: () => pip,
  });
}

function heard(target: HTMLVideoElement, type: 'play' | 'pause'): Event {
  const event = new Event(type);
  target.dispatchEvent(event);
  return event;
}

describe('WebRoomPlayer.outside', () => {
  afterEach(() => {
    Reflect.deleteProperty(document, 'hidden');
    Reflect.deleteProperty(document, 'pictureInPictureElement');
  });

  it('hears a pause the room did not ask for', () => {
    const video = element({ paused: false });
    const { player } = driven('inPlace', video.el);
    player.play();
    video.now.paused = true;

    expect(player.outside(heard(video.el, 'pause'))).toBe('pause');
  });

  it('hears a play the room did not ask for', () => {
    const video = element();
    const { player } = driven('inPlace', video.el);
    player.pause();
    video.now.paused = false;

    expect(player.outside(heard(video.el, 'play'))).toBe('play');
  });

  it('goes by what the element does now rather than by the event', () => {
    const video = element();
    const { player } = driven('inPlace', video.el);
    player.pause();
    player.play();
    video.now.paused = false;

    expect(player.outside(heard(video.el, 'pause'))).toBeNull();
  });

  it('hears a pause from the picture in picture window in a hidden tab', () => {
    const video = element({ paused: false });
    const { player } = driven('inPlace', video.el);
    player.play();
    video.now.paused = true;
    tab({ hidden: true, pip: video.el });

    expect(player.outside(heard(video.el, 'pause'))).toBe('pause');
  });

  it.each<[string, (video: ReturnType<typeof element>, player: WebRoomPlayer) => Event]>([
    ['before the room asked anything', (video) => heard(video.el, 'pause')],
    [
      'for a pause the room asked for',
      (video, player) => {
        player.pause();
        return heard(video.el, 'pause');
      },
    ],
    [
      'for another element',
      (_video, player) => {
        player.play();
        return heard(element().el, 'pause');
      },
    ],
    [
      'at the end',
      (video, player) => {
        player.play();
        video.now.ended = true;
        return heard(video.el, 'pause');
      },
    ],
    [
      'for an element no longer on the page',
      (video, player) => {
        player.play();
        video.el.remove();
        return heard(video.el, 'pause');
      },
    ],
    [
      'in a hidden tab',
      (video, player) => {
        player.play();
        tab({ hidden: true });
        return heard(video.el, 'pause');
      },
    ],
  ])('hears nothing %s', (_case, act) => {
    const video = element();
    const { player } = driven('inPlace', video.el);

    const event = act(video, player);

    expect(player.outside(event)).toBeNull();
  });

  it('hears nothing without an element', () => {
    const { player } = driven('none', null);
    player.play();

    expect(player.outside(new Event('pause'))).toBeNull();
  });
});
