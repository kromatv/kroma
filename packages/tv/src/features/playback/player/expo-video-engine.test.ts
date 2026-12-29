import type { HlsMasterDeclaration, MediaItem } from '@kromatv/client/media';
import { NATIVE_TV_CAPS } from '@kromatv/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineOptions } from './base-engine';
import { NATIVE_SEEK_AHEAD } from './base-engine';
import { nativeBufferBudget } from '@kromatv/ui/native-player';
import { bilingual, fakeListeners } from '#tv/shared/playback/engine.fixture';
import { echoClient, optionsFor } from './engine-options.fixture';
import { mediaItem } from '#tv/shared/media.fixtures';
import { ExpoVideoEngine } from './expo-video-engine';
import { type FakeVideoPlayer, players } from './expo-video.fixture';

vi.mock('expo-video', async () => {
  const { fakeCreateVideoPlayer } = await import('./expo-video.fixture');
  return { createVideoPlayer: fakeCreateVideoPlayer };
});

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

type Fake = FakeVideoPlayer;

const item = mediaItem({ id: 'ev1' });
const opts = optionsFor(echoClient(), item);
const budget = nativeBufferBudget();

const twoLanguages = bilingual(item);

function listed(): { id: string; language: string }[] {
  return [
    { id: 'audio-0', language: 'en' },
    { id: 'audio-1', language: 'fr' },
  ];
}

function make(over: Partial<EngineOptions> = {}) {
  const listeners = over.listeners ?? fakeListeners();
  const e = new ExpoVideoEngine(opts({ ...over, listeners }));
  return { e, listeners };
}

function current(e: ExpoVideoEngine): Fake {
  return e.videoPlayer as unknown as Fake;
}

function serverStarts(...starts: string[]) {
  const answers = [...starts];
  const fetch = vi.fn(() => {
    const start = answers.shift() ?? null;
    return Promise.resolve({ status: 200, headers: { get: () => start } });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function heldStarts() {
  const pending: Array<(start: string) => void> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise((resolve) => {
          pending.push((start) => resolve({ status: 200, headers: { get: () => start } }));
        }),
    ),
  );
  return pending;
}

const answered = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  players.length = 0;
  serverStarts();
});

it('asks the server for another sound than the DTS a file was refused for', () => {
  const declared: HlsMasterDeclaration[] = [];
  const set = optionsFor(echoClient(declared), item);
  const engine = new ExpoVideoEngine(set({ capabilities: NATIVE_TV_CAPS }));

  current(engine).emit('statusChange', { status: 'error', error: { message: 'no such decoder' } });

  expect(current(engine).replaced.at(-1) ?? current(engine).uri).toContain('master:ev1');
  expect(declared.at(-1)?.copyCodecs).toContain('eac3');
  expect(declared.at(-1)?.copyCodecs).not.toContain('dts');
});

describe('ExpoVideoEngine construction', () => {
  it('direct mode opens the original file and plays it', () => {
    const { e } = make({ direct: true });
    expect(players).toHaveLength(1);
    expect(current(e).uri).toBe('stream:ev1');
    expect(current(e).plays).toBe(1);
    expect(e.isPaused()).toBe(false);
  });

  it('master mode opens the anchored remux at the resume point', () => {
    const { e } = make({ direct: false, startSec: 300, initialRendition: 2 });
    expect(current(e).uri).toBe('master:ev1:false:300:2');
    // The master's own clock starts again at 0.
    expect(e.position()).toBe(300);
  });

  it('tells the surface about the player BEFORE starting it', () => {
    const listeners = fakeListeners();
    let playsAtAnnounce = -1;
    listeners.onSurfaceChange = vi.fn(() => {
      playsAtAnnounce = players.at(-1)?.plays ?? -1;
    });
    make({ listeners });
    expect(playsAtAnnounce).toBe(0);
    expect(listeners.onSurfaceChange).toHaveBeenCalledTimes(1);
  });

  it('sets a coarse time-update interval rather than reporting per frame', () => {
    const { e } = make();
    expect(current(e).timeUpdateEventInterval).toBeGreaterThan(0);
  });

  it('bounds what Media3 may buffer, on every player it opens', () => {
    const { e } = make({ direct: false, startSec: 0 });
    expect(current(e).bufferOptions).toEqual(budget);

    e.seekTo(NATIVE_SEEK_AHEAD + 120);

    expect(players).toHaveLength(1);
    expect(current(e).replaced).toHaveLength(1);
    expect(current(e).bufferOptions).toEqual(budget);
  });
});

describe('ExpoVideoEngine resume seek', () => {
  it('direct: asks for the resume point as it opens the file', () => {
    const { e, listeners } = make({ direct: true, startSec: 42 });

    expect(current(e).currentTime).toBe(42);
    current(e).emit('statusChange', { status: 'readyToPlay' });
    expect(current(e).currentTime).toBe(42);
    expect(e.position()).toBe(42);
    expect(listeners.onReady).toHaveBeenCalledTimes(1);
  });

  it('direct: asks again once ready, of a player that dropped the seek', () => {
    const { e } = make({ direct: true, startSec: 42 });
    current(e).currentTime = 0;

    current(e).emit('statusChange', { status: 'readyToPlay' });

    expect(current(e).currentTime).toBe(42);
  });

  it('direct: lets a player that landed on the picture before play on', () => {
    const { e } = make({ direct: true, startSec: 42 });
    current(e).currentTime = 38;

    current(e).emit('statusChange', { status: 'readyToPlay' });

    expect(current(e).currentTime).toBe(38);
  });

  it('master: nothing to seek, the server anchored it', () => {
    const { e } = make({ direct: false, startSec: 300 });
    current(e).emit('statusChange', { status: 'readyToPlay' });
    expect(current(e).currentTime).toBe(0);
    expect(e.position()).toBe(300);
  });

  it('applies the resume seek only once', () => {
    const { e } = make({ direct: true, startSec: 42 });
    current(e).emit('statusChange', { status: 'readyToPlay' });
    current(e).currentTime = 55;
    current(e).emit('statusChange', { status: 'readyToPlay' });
    expect(current(e).currentTime).toBe(55);
  });
});

describe('ExpoVideoEngine event mapping', () => {
  it('time updates the absolute position and the buffer', () => {
    const { e, listeners } = make({ direct: true });
    current(e).bufferedPosition = 30;
    current(e).emit('timeUpdate', { currentTime: 15 });
    expect(e.position()).toBe(15);
    expect(listeners.onTime).toHaveBeenCalledWith(15);
    expect(listeners.onBuffered).toHaveBeenCalledWith(30);
  });

  it('takes the buffer off the event, so a player that throws still reports one', () => {
    const { e, listeners } = make({ direct: true });
    // Read in the middle of a swap, the property throws.
    Object.defineProperty(current(e), 'bufferedPosition', {
      get() {
        throw new Error('released');
      },
    });
    current(e).emit('timeUpdate', { currentTime: 15, bufferedPosition: 42 });
    expect(listeners.onBuffered).toHaveBeenCalledWith(42);
  });

  it('master reports position and buffer relative to the anchor', () => {
    const { e, listeners } = make({ direct: false, startSec: 300 });
    current(e).bufferedPosition = 20;
    current(e).emit('timeUpdate', { currentTime: 10 });
    expect(e.position()).toBe(310);
    expect(listeners.onTime).toHaveBeenCalledWith(310);
    expect(listeners.onBuffered).toHaveBeenCalledWith(320);
  });

  it('direct duration overrides the runtime; master keeps the catalogue value', () => {
    const direct = make({ direct: true });
    current(direct.e).duration = 5400;
    current(direct.e).emit('timeUpdate', { currentTime: 1 });
    expect(direct.e.duration()).toBe(5400);
    expect(direct.listeners.onDuration).toHaveBeenCalledWith(5400);

    // The master's duration is what is left after its anchor.
    const master = make({ direct: false, startSec: 300 });
    current(master.e).duration = 12;
    current(master.e).emit('timeUpdate', { currentTime: 1 });
    expect(master.e.duration()).toBe(100);
    expect(master.listeners.onDuration).not.toHaveBeenCalled();
  });

  it('maps transport, loading and end-of-file to the listeners', () => {
    const { e, listeners } = make();
    current(e).emit('playingChange', { isPlaying: false });
    expect(listeners.onPause).toHaveBeenCalledTimes(1);
    expect(e.isPaused()).toBe(true);

    current(e).emit('playingChange', { isPlaying: true });
    expect(listeners.onPlay).toHaveBeenCalledTimes(1);
    expect(e.isPaused()).toBe(false);

    current(e).emit('statusChange', { status: 'loading' });
    expect(listeners.onWaiting).toHaveBeenCalledTimes(1);

    current(e).emit('playToEnd');
    expect(listeners.onEnded).toHaveBeenCalledTimes(1);
  });

  it('starts a film that ran to its end again when it is told to play', () => {
    const { e } = make({ direct: true });
    const player = current(e);
    const playsBefore = player.plays;
    player.emit('playToEnd');

    e.play();

    expect(player.replays).toBe(1);
    expect(player.plays).toBe(playsBefore + 1);
  });

  it('plays on from where it is when the film has not ended', () => {
    const { e } = make({ direct: true });

    e.play();

    expect(current(e).replays).toBe(0);
  });

  it('plays on from where a seek put it, after the film had ended', () => {
    const { e } = make({ direct: true });
    current(e).emit('playToEnd');
    e.seekTo(30);

    e.play();

    expect(current(e).replays).toBe(0);
    expect(current(e).currentTime).toBe(30);
  });

  it('ignores a status the player reports that the chrome has no state for', () => {
    const { e, listeners } = make();
    current(e).emit('statusChange', { status: 'idle' });
    expect(listeners.onWaiting).not.toHaveBeenCalled();
    expect(listeners.onReady).not.toHaveBeenCalled();
    expect(listeners.onError).not.toHaveBeenCalled();
  });
});

describe('ExpoVideoEngine transport', () => {
  it('play and pause drive the open player and the reported state', () => {
    const { e } = make({ direct: true });
    const player = current(e);
    const played = player.plays;
    e.pause();
    expect(player.pauses).toBe(1);
    expect(e.isPaused()).toBe(true);
    e.play();
    expect(player.plays).toBe(played + 1);
    expect(e.isPaused()).toBe(false);
  });

  it('play and pause are inert once the engine is destroyed', () => {
    const { e } = make({ direct: true });
    const player = current(e);
    const played = player.plays;
    const pausedCount = player.pauses;
    e.destroy();
    e.play();
    e.pause();
    expect(player.plays).toBe(played);
    expect(player.pauses).toBe(pausedCount + 1);
  });
});

describe('ExpoVideoEngine direct -> master fallback', () => {
  it('a file the platform cannot demux comes back remuxed, at the same position', () => {
    // AVFoundation has no Matroska demuxer.
    const { e, listeners } = make({ direct: true });
    current(e).emit('timeUpdate', { currentTime: 90 });
    current(e).emit('statusChange', { status: 'error' });

    expect(listeners.onWaiting).toHaveBeenCalled();
    expect(listeners.onError).not.toHaveBeenCalled();
    expect(current(e).uri).toBe('master:ev1:false:90:0');
    expect(e.position()).toBe(90);
  });

  it('falls back once; a second failure is a real error', () => {
    const { e, listeners } = make({ direct: true });
    current(e).emit('statusChange', { status: 'error' });
    expect(listeners.onError).not.toHaveBeenCalled();
    current(e).emit('statusChange', { status: 'error' });
    expect(listeners.onError).toHaveBeenCalledTimes(1);
  });

  it('resumes a film that was playing, and stays paused if it was not', () => {
    const playing = make({ direct: true });
    const before = current(playing.e).plays;
    current(playing.e).emit('statusChange', { status: 'error' });
    expect(current(playing.e).plays).toBe(before + 1);

    const paused = make({ direct: true });
    paused.e.pause();
    const pausedBefore = current(paused.e).plays;
    current(paused.e).emit('statusChange', { status: 'error' });
    expect(current(paused.e).plays).toBe(pausedBefore);
  });
});

describe('ExpoVideoEngine seeking', () => {
  it('direct: seeks the open file and reports the new position immediately', () => {
    const { e, listeners } = make({ direct: true });
    const player = current(e);
    e.seekTo(70);
    expect(player.currentTime).toBe(70);
    expect(player.replaced).toEqual([]);
    expect(listeners.onTime).toHaveBeenCalledWith(70);
  });

  it('master: a seek inside the anchored playlist is native, not a re-anchor', () => {
    const { e, listeners } = make({ direct: false, startSec: 300 });
    const player = current(e);
    e.seekTo(350);
    expect(player.replaced).toEqual([]);
    expect(player.currentTime).toBe(50);
    expect(e.position()).toBe(350);
    expect(listeners.onTime).toHaveBeenCalledWith(350);
  });

  it('master: the native-seek window ends exactly at NATIVE_SEEK_AHEAD', () => {
    const edge = make({ direct: false, startSec: 300 });
    edge.e.seekTo(300 + NATIVE_SEEK_AHEAD);
    expect(current(edge.e).replaced).toEqual([]);

    const past = make({ direct: false, startSec: 300 });
    past.e.seekTo(300 + NATIVE_SEEK_AHEAD + 1);
    expect(current(past.e).replaced).toEqual(['master:ev1:false:361:0']);
    expect(past.e.position()).toBe(361);
  });

  it('master: seeking before the anchor needs a new one', () => {
    const { e } = make({ direct: false, startSec: 300 });
    e.seekTo(120);
    expect(current(e).replaced).toEqual(['master:ev1:false:120:0']);
    expect(e.position()).toBe(120);
  });

  it('re-anchors by re-pointing the SAME player, keeping the picture up', () => {
    const { e, listeners } = make({ direct: false, startSec: 300 });
    const player = current(e);
    e.seekTo(120);
    expect(players).toHaveLength(1);
    expect(current(e)).toBe(player);
    expect(listeners.onSurfaceChange).toHaveBeenCalledTimes(1);
  });

  it('a player that will not take a new source is replaced outright', () => {
    const { e, listeners } = make({ direct: false, startSec: 300 });
    const first = current(e);
    first.replaceThrows = true;
    e.seekTo(120);
    expect(players).toHaveLength(2);
    expect(current(e)).not.toBe(first);
    expect(current(e).uri).toBe('master:ev1:false:120:0');
    expect(listeners.onSurfaceChange).toHaveBeenCalledTimes(2);
  });

  it('a re-anchor while paused does not start the film', () => {
    const { e } = make({ direct: false, startSec: 300 });
    const player = current(e);
    e.pause();
    const before = player.plays;
    e.seekTo(120);
    expect(player.plays).toBe(before);
    expect(e.isPaused()).toBe(true);
  });

  it('a replacement player opened while paused stays paused', () => {
    const { e } = make({ direct: false, startSec: 300 });
    const first = current(e);
    first.replaceThrows = true;
    e.pause();
    e.seekTo(120);
    expect(current(e)).not.toBe(first);
    expect(current(e).plays).toBe(0);
    expect(e.isPaused()).toBe(true);
  });

  it('seekTo is inert once the engine is destroyed', () => {
    const { e } = make({ direct: false, startSec: 300 });
    const player = current(e);
    e.destroy();
    e.seekTo(120);
    expect(players).toHaveLength(1);
    expect(player.replaced).toEqual([]);
    expect(e.position()).toBe(300);
  });
});

describe('ExpoVideoEngine audio', () => {
  it('direct: switches track in place, with no server round trip', () => {
    const { e } = make({ direct: true, item: twoLanguages });
    const player = current(e);
    player.availableAudioTracks = listed();
    player.emit('statusChange', { status: 'readyToPlay' });

    e.setAudioRendition(1);

    expect(player.audioTrack).toEqual({ id: 'audio-1', language: 'fr' });
    expect(player.replaced).toEqual([]);
  });

  it('direct: selects the chosen track once the file is ready', () => {
    const { e } = make({ direct: true, item: twoLanguages, initialRendition: 1 });
    const player = current(e);
    player.availableAudioTracks = listed();

    player.emit('statusChange', { status: 'readyToPlay' });

    expect(player.audioTrack).toEqual({ id: 'audio-1', language: 'fr' });
    expect(player.replaced).toEqual([]);
  });

  it('direct: selects the chosen track only once', () => {
    const { e } = make({ direct: true, item: twoLanguages, initialRendition: 1 });
    const player = current(e);
    player.availableAudioTracks = listed();
    player.emit('statusChange', { status: 'readyToPlay' });
    player.audioTrack = listed()[0];

    player.emit('statusChange', { status: 'readyToPlay' });

    expect(player.audioTrack).toEqual({ id: 'audio-0', language: 'en' });
  });

  it('direct: asks for the language where the player lists the tracks in its own order', () => {
    const { e } = make({ direct: true, item: twoLanguages, initialRendition: 0 });
    const player = current(e);
    player.availableAudioTracks = [
      { id: 'audio-0', language: 'fr' },
      { id: 'audio-1', language: 'en' },
    ];

    player.emit('statusChange', { status: 'readyToPlay' });

    expect(player.audioTrack).toEqual({ id: 'audio-1', language: 'en' });
  });

  it('direct: asks at open even when the player claims the track already plays', () => {
    const { e } = make({ direct: true, item: twoLanguages, initialRendition: 0 });
    const player = current(e);
    player.availableAudioTracks = listed();
    player.claimed = listed()[0];

    player.emit('statusChange', { status: 'readyToPlay' });

    expect(player.asked).toEqual([{ id: 'audio-0', language: 'en' }]);
  });

  it('direct: a pick of the track already chosen asks the player again', () => {
    const { e } = make({ direct: true, item: twoLanguages, initialRendition: 0 });
    const player = current(e);
    player.availableAudioTracks = listed();
    player.emit('statusChange', { status: 'readyToPlay' });

    e.setAudioRendition(0);

    expect(player.asked).toHaveLength(2);
  });

  it('direct: holds the pick until the player lists its tracks', () => {
    const { e } = make({ direct: true, item: twoLanguages, initialRendition: 1 });
    const player = current(e);
    player.emit('statusChange', { status: 'readyToPlay' });
    player.availableAudioTracks = listed();

    player.emit('availableAudioTracksChange', { availableAudioTracks: listed() });

    expect(player.audioTrack).toEqual({ id: 'audio-1', language: 'fr' });
  });

  it('direct: a list that arrives without the wanted track plays through the remux', () => {
    const { e } = make({ direct: true, item: twoLanguages, initialRendition: 1 });
    const player = current(e);
    player.emit('statusChange', { status: 'readyToPlay' });
    player.availableAudioTracks = [{ id: 'audio-0', language: 'en' }];

    player.emit('availableAudioTracksChange', {
      availableAudioTracks: player.availableAudioTracks,
    });

    expect(player.replaced).toEqual(['master:ev1:false:0:1']);
  });

  it('direct: asks nothing of the player for a file with one audio track', () => {
    const { e } = make({ direct: true });
    const player = current(e);
    player.availableAudioTracks = listed();

    player.emit('statusChange', { status: 'readyToPlay' });

    expect(player.asked).toEqual([]);
  });

  it('direct: a track the player does not list plays through the server remux', () => {
    const { e } = make({ direct: true, item: twoLanguages });
    const player = current(e);
    player.emit('statusChange', { status: 'readyToPlay' });
    player.availableAudioTracks = [{ id: 'audio-0', language: 'en' }];

    e.setAudioRendition(1);

    expect(player.replaced).toEqual(['master:ev1:false:0:1']);
  });

  it('direct: a track missing at open plays through the remux from the resume point', () => {
    const { e } = make({ direct: true, item: twoLanguages, initialRendition: 1, startSec: 42 });
    const player = current(e);
    player.availableAudioTracks = [{ id: 'audio-0', language: 'en' }];

    player.emit('statusChange', { status: 'readyToPlay' });

    expect(player.replaced).toEqual(['master:ev1:false:42:1']);
    expect(player.currentTime).toBe(0);
  });

  it('direct: a track missing at open never reports the replaced file ready', () => {
    const { e, listeners } = make({ direct: true, item: twoLanguages, initialRendition: 1 });
    const player = current(e);
    player.availableAudioTracks = [{ id: 'audio-0', language: 'en' }];

    player.emit('statusChange', { status: 'readyToPlay' });

    expect(listeners.onReady).not.toHaveBeenCalled();
  });

  it('setAudioRendition is inert once the engine is destroyed', () => {
    const { e } = make({ direct: false, startSec: 300 });
    const player = current(e);
    e.destroy();
    e.setAudioRendition(1);
    expect(players).toHaveLength(1);
    expect(player.replaced).toEqual([]);
  });

  it('master: a new track means a new master at the current position', () => {
    const { e } = make({ direct: false, startSec: 300 });
    const player = current(e);
    e.setAudioRendition(1);
    expect(player.replaced).toEqual(['master:ev1:false:300:1']);
  });

  it('ignores a repeat of the rendition already playing', () => {
    const { e } = make({ direct: false, startSec: 300, initialRendition: 1 });
    e.setAudioRendition(1);
    expect(current(e).replaced).toEqual([]);
  });

  it('reports whether the item offers a choice at all', () => {
    const { e } = make();
    const one = { audio: { index: 0 } } as unknown as MediaItem;
    const two = { audioTracks: [{ index: 0 }, { index: 1 }] } as unknown as MediaItem;
    expect(e.hasMultipleAudioTracks(one)).toBe(false);
    expect(e.hasMultipleAudioTracks(two)).toBe(true);
  });
});

describe('ExpoVideoEngine player lifetime', () => {
  it('pauses a retired player at once but releases it a beat later', () => {
    // <VideoView> holds the old player until React draws again.
    vi.useFakeTimers();
    const { e } = make({ direct: false, startSec: 300 });
    const first = current(e);
    first.replaceThrows = true;
    e.seekTo(120);

    expect(first.pauses).toBeGreaterThan(0);
    expect(first.released).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(first.released).toBe(true);
  });

  it('releases at once when the ENGINE is destroyed, not a beat later', () => {
    vi.useFakeTimers();
    const { e } = make({ direct: true, startSec: 0 });
    const player = current(e);

    e.destroy();

    expect(player.released).toBe(true);
  });

  it('a retired player cannot write over the one that replaced it', () => {
    // AVFoundation reports a failed track many seconds late.
    const { e, listeners } = make({ direct: false, startSec: 300 });
    const first = current(e);
    first.replaceThrows = true;
    e.seekTo(120);
    const second = current(e);
    expect(second).not.toBe(first);

    first.emit('timeUpdate', { currentTime: 900 });
    first.emit('statusChange', { status: 'error' });
    expect(e.position()).toBe(120);
    expect(listeners.onError).not.toHaveBeenCalled();

    second.emit('timeUpdate', { currentTime: 5 });
    expect(e.position()).toBe(125);
  });

  it('reading a released player returns nothing rather than throwing', () => {
    // A released shared object throws on a read.
    const { e } = make({ direct: false, startSec: 300 });
    current(e).throwOnRead = true;
    expect(() => e.bufferedEnd()).not.toThrow();
    expect(e.bufferedEnd()).toBe(300);
    expect(() => current(e).emit('timeUpdate', { currentTime: 4 })).not.toThrow();
  });

  it('a non-finite buffer reads as zero', () => {
    const { e } = make({ direct: true });
    current(e).bufferedPosition = Number.NaN;
    expect(e.bufferedEnd()).toBe(0);
  });

  it('an engine with no player left reports only its anchor as buffered', () => {
    const { e } = make({ direct: false, startSec: 300 });
    e.destroy();
    expect(e.videoPlayer).toBeNull();
    expect(e.bufferedEnd()).toBe(300);
  });

  it('an in-flight event from a retired player cannot move the successor', () => {
    const { e, listeners } = make({ direct: false, startSec: 300 });
    const first = current(e);
    first.replaceThrows = true;
    e.seekTo(120);
    const second = current(e);
    expect(second).not.toBe(first);

    first.emitStale('timeUpdate', { currentTime: 900 });
    first.emitStale('statusChange', { status: 'error' });
    expect(e.position()).toBe(120);
    expect(listeners.onError).not.toHaveBeenCalled();
    expect(listeners.onWaiting).not.toHaveBeenCalled();
  });

  it('has no length to report once whoever hears its time has destroyed it', () => {
    const { e, listeners } = make({ direct: true });
    current(e).duration = 90;
    vi.mocked(listeners.onTime).mockImplementation(() => e.destroy());

    current(e).emit('timeUpdate', { currentTime: 4 });

    expect(listeners.onDuration).not.toHaveBeenCalled();
    expect(e.duration()).toBe(100);
  });

  it('an in-flight event after destroy reaches nothing', () => {
    const { e, listeners } = make({ direct: true });
    const player = current(e);
    e.destroy();
    player.emitStale('timeUpdate', { currentTime: 900 });
    player.emitStale('statusChange', { status: 'error' });
    expect(e.position()).toBe(0);
    expect(listeners.onTime).not.toHaveBeenCalled();
    expect(listeners.onError).not.toHaveBeenCalled();
  });

  it('destroy detaches the listeners and retires the player', () => {
    vi.useFakeTimers();
    const { e, listeners } = make({ direct: true });
    const player = current(e);
    e.destroy();

    expect(e.videoPlayer).toBeNull();
    expect(player.subs.every((s) => s.removed)).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(player.released).toBe(true);

    player.emit('statusChange', { status: 'error' });
    expect(listeners.onError).not.toHaveBeenCalled();
  });
});

const rowsOf = (e: ReturnType<typeof make>['e']) =>
  Object.fromEntries((e.debugRows?.() ?? []).map((r) => [r.label, r.value]));

describe('what the stats panel asks the engine', () => {
  it('names the plane even before a player exists', () => {
    const { e } = make({ direct: true });
    e.destroy();
    expect(rowsOf(e).Plane).toBeTruthy();
  });

  it('reports only what the player answered, never a zero standing for unknown', () => {
    const { e } = make({ direct: true });
    Object.assign(current(e), {
      status: 'readyToPlay',
      playbackRate: 1,
      videoTrack: {
        mimeType: 'video/hevc',
        size: { width: 3840, height: 2160 },
        frameRate: 23.976,
        peakBitrate: 42_000_000,
        averageBitrate: null,
        bitrate: null,
        videoRange: 'HLG',
        isSupported: true,
      },
    });

    const rows = rowsOf(e);
    expect(rows['Player state']).toBe('readyToPlay');
    expect(rows.Track).toBe('video/hevc');
    expect(rows['Track size']).toBe('3840×2160');
    expect(rows['Frame rate']).toBe('23.98 fps');
    expect(rows.Bitrate).toBe('42.0 Mb/s');
    expect(rows.Range).toBe('HLG');
    expect(rows.Rate).toBeUndefined();
    expect(rows.Decoder).toBeUndefined();
  });

  it('says so when the device has no decoder for the track', () => {
    const { e } = make({ direct: true });
    Object.assign(current(e), {
      status: 'readyToPlay',
      playbackRate: 1.5,
      videoTrack: {
        mimeType: null,
        size: { width: 0, height: 0 },
        frameRate: null,
        peakBitrate: null,
        averageBitrate: null,
        bitrate: null,
        videoRange: null,
        isSupported: false,
      },
    });

    const rows = rowsOf(e);
    expect(rows.Decoder).toBe('unsupported');
    expect(rows.Rate).toBe('1.5x');
    expect(rows.Track).toBeUndefined();
    expect(rows['Track size']).toBeUndefined();
    expect(rows.Bitrate).toBeUndefined();
  });

  it('survives a player that throws on every read, which is what a swap looks like', () => {
    const { e } = make({ direct: true });
    const get = vi.fn().mockThrow(new Error('native shared object released'));

    Object.defineProperties(current(e), {
      status: { get },
      playbackRate: { get },
      videoTrack: { get },
    });

    expect(rowsOf(e)).toEqual({ Plane: expect.any(String) });
  });
});

describe('ExpoVideoEngine master start', () => {
  it('counts a master from the start the server says its remux began at', async () => {
    serverStarts('96.043');
    const { e, listeners } = make({ direct: false, startSec: 100 });

    await answered();
    current(e).emit('timeUpdate', { currentTime: 2 });

    expect(e.position()).toBeCloseTo(98.043);
    expect(listeners.onTime).toHaveBeenLastCalledWith(e.position());
  });

  it('counts a re-anchored master from the start the server names for it', async () => {
    serverStarts('96.043', '48.048');
    const { e } = make({ direct: false, startSec: 100 });
    await answered();

    e.seekTo(50);
    await answered();

    expect(current(e).replaced).toEqual(['master:ev1:false:50:0']);
    expect(e.position()).toBeCloseTo(48.048);
  });

  it('keeps the start of the newest anchor when an older one answers last', async () => {
    const pending = heldStarts();
    const { e } = make({ direct: false, startSec: 300 });

    e.seekTo(120);
    pending[1]?.('118.118');
    await answered();
    pending[0]?.('296.296');
    await answered();

    expect(e.position()).toBeCloseTo(118.118);
  });

  it('keeps the anchor it asked for when the server names no start', async () => {
    serverStarts();
    const { e } = make({ direct: false, startSec: 300 });

    await answered();

    expect(e.position()).toBe(300);
  });

  it('asks the server nothing for a direct file', async () => {
    const fetch = serverStarts('7');

    make({ direct: true, startSec: 300 });
    await answered();

    expect(fetch).not.toHaveBeenCalled();
  });
});
