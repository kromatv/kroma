import type { MediaItem } from '@kromatv/client/media';
import { NATIVE_TV_CAPS, type PlayEnv } from '@kromatv/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnginePref } from '#tv/shared/settings/engine-pref';

const rn = vi.hoisted(() => ({ os: 'ios' as 'ios' | 'android' | 'tizen' }));
vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return rn.os;
    },
  },
}));

const nativeDirectPlayable = vi.hoisted(() => vi.fn(() => true));
const beyondDecoder = vi.hoisted(() => vi.fn(() => null));
const OVERSIZED = {
  frame: { width: 3840, height: 2160 },
  limit: { width: 1920, height: 1920 },
} as never;
vi.mock('@kromatv/core', async (original) => ({
  ...(await original<typeof import('@kromatv/core')>()),
  beyondDecoder,
  nativeDirectPlayable,
}));

const built = vi.hoisted(() => ({ args: [] as unknown[] }));
vi.mock('#tv/features/playback/player/expo-video-engine', () => ({
  ExpoVideoEngine: class {
    constructor(args: unknown) {
      built.args.push(args);
    }
  },
}));

const vlc = vi.hoisted(() => ({ available: false, args: [] as unknown[] }));
vi.mock('#tv/shared/playback/vlc-plane', () => ({
  vlcAvailable: () => vlc.available,
}));
vi.mock('#tv/features/playback/player/vlc-engine', () => ({
  VlcEngine: class {
    constructor(args: unknown) {
      vlc.args.push(args);
    }
  },
}));

import { echoClient } from '#tv/features/playback/player/engine-options.fixture';
import { createTvEngine, type Engine, masterUrl, planEngine } from './backend';

const item = { id: 'itm_1' } as MediaItem;
const env = {} as PlayEnv;

const caps = { ...NATIVE_TV_CAPS, av1: true };
const plan = (pref: EnginePref = 'auto') => planEngine(item, env, pref, caps);

const args = (eng: Engine) => ({
  plan: {
    eng,
    surface: eng === 'vlc' ? 'vlc' : 'video',
    playbackMode: 'direct',
    deviceLabel: 'Apple TV',
    rebuildKey: eng,
  } as const,
  client: {} as never,
  item,
  durationSec: 1200,
  rendition: 2,
  startSec: 40,
  audioFilter: 'off' as never,
  dom: { video: null, nativeHls: undefined },
  listeners: {} as never,
});

const filtered = (eng: Engine) =>
  masterUrl({ ...args(eng), client: echoClient(), audioFilter: 'night' });

beforeEach(() => {
  rn.os = 'ios';
  built.args = [];
  vlc.args = [];
  vlc.available = false;
  nativeDirectPlayable.mockReset();
  nativeDirectPlayable.mockReturnValue(true);
});

describe('the one question it asks', () => {
  it('asks about THIS platform’s player, and tells it what this set opens', () => {
    rn.os = 'ios';
    plan();
    // AVPlay demuxes Matroska, AVFoundation does not.
    expect(nativeDirectPlayable).toHaveBeenCalledWith(item, 'ios', caps);

    rn.os = 'android';
    plan();
    expect(nativeDirectPlayable).toHaveBeenLastCalledWith(item, 'android', caps);

    rn.os = 'tizen';
    plan();
    expect(nativeDirectPlayable).toHaveBeenLastCalledWith(item, 'tizen', caps);
  });

  it('opens the original file when the player can', () => {
    nativeDirectPlayable.mockReturnValue(true);
    expect(plan()).toMatchObject({ eng: 'expo-direct', playbackMode: 'direct' });
  });

  it('asks the server to remux when it cannot', () => {
    nativeDirectPlayable.mockReturnValue(false);
    expect(plan()).toMatchObject({ eng: 'expo-remux', playbackMode: 'remux' });
  });

  it('sends a picture over the decoder ceiling to the server, which is the only path that scales', () => {
    nativeDirectPlayable.mockReturnValue(true);
    beyondDecoder.mockReturnValue(OVERSIZED);

    expect(plan()).toMatchObject({ eng: 'expo-remux', playbackMode: 'remux' });

    beyondDecoder.mockReturnValue(null);
  });

  it('outranks even a named engine, because no decoder here takes that frame', () => {
    vlc.available = true;
    beyondDecoder.mockReturnValue(OVERSIZED);

    expect(plan('vlc')).toMatchObject({ eng: 'expo-remux' });

    beyondDecoder.mockReturnValue(null);
    expect(plan('vlc')).toMatchObject({ eng: 'vlc' });
  });

  it('never reports a transcode, because the audio is never re-encoded', () => {
    for (const answer of [true, false]) {
      nativeDirectPlayable.mockReturnValue(answer);
      expect(plan().playbackMode).not.toBe('transcode');
    }
  });
});

describe('the engine preference', () => {
  it('is honoured where it is meaningful: remux forces the server path', () => {
    nativeDirectPlayable.mockReturnValue(true);
    expect(plan('remux')).toMatchObject({ eng: 'expo-remux', playbackMode: 'remux' });
  });

  it('does not even ask when remux is forced', () => {
    plan('remux');
    expect(nativeDirectPlayable).not.toHaveBeenCalled();
  });

  it('ignores the browser-only prefs, which have no native counterpart', () => {
    nativeDirectPlayable.mockReturnValue(true);
    for (const pref of ['auto', 'avplay', 'webview', 'mpv'] as EnginePref[]) {
      expect(plan(pref).eng).toBe('expo-direct');
    }
  });
});

describe('what the plan reports', () => {
  it('names the device it is actually running on', () => {
    rn.os = 'ios';
    expect(plan().deviceLabel).toBe('Apple TV');
    rn.os = 'android';
    expect(plan().deviceLabel).toBe('Android TV');
    rn.os = 'tizen';
    expect(plan().deviceLabel).toBe('Samsung TV');
  });

  it('always renders to the one native surface', () => {
    nativeDirectPlayable.mockReturnValue(false);
    expect(plan().surface).toBe('video');
    nativeDirectPlayable.mockReturnValue(true);
    expect(plan().surface).toBe('video');
  });

  it('changes the rebuild key on exactly the one decision it makes', () => {
    nativeDirectPlayable.mockReturnValue(true);
    const direct = plan().rebuildKey;
    nativeDirectPlayable.mockReturnValue(false);
    const remux = plan().rebuildKey;
    expect(direct).not.toBe(remux);

    rn.os = 'android';
    expect(plan().rebuildKey).toBe(remux);
  });
});

describe('building the engine', () => {
  it('always succeeds: the player owns its own surface', () => {
    expect(createTvEngine(args('expo-direct'))).not.toBeNull();
  });

  it('passes the plan’s decision through as the engine’s mode', () => {
    createTvEngine(args('expo-direct'));
    expect(built.args.at(-1)).toMatchObject({ direct: true });

    createTvEngine(args('expo-remux'));
    expect(built.args.at(-1)).toMatchObject({ direct: false });
  });

  it('hands the engine where to start and what to start with', () => {
    createTvEngine(args('expo-direct'));
    expect(built.args.at(-1)).toMatchObject({
      item,
      durationSec: 1200,
      initialRendition: 2,
      startSec: 40,
    });
  });
});

describe('the master it opens a title at', () => {
  it('starts where the viewer left it, in the language picked', () => {
    const opening = { ...args('expo-remux'), client: echoClient() };

    expect(masterUrl(opening)).toBe('master:itm_1:false:40:2');
  });

  it('has the sound mode in it, for a film that would play from its file too', () => {
    expect(filtered('expo-remux')).toBe('master:itm_1:false:40:2:night');
    expect(filtered('expo-direct')).toBe('master:itm_1:false:40:2:night');
    expect(filtered('vlc')).toBeNull();
  });

  it('is null for a player that opens the file', () => {
    expect(masterUrl({ ...args('expo-direct'), client: echoClient() })).toBeNull();
    expect(masterUrl({ ...args('vlc'), client: echoClient() })).toBeNull();
  });
});

describe('the libVLC engine', () => {
  it('is offered only where a shell registered a plane', () => {
    nativeDirectPlayable.mockReturnValue(true);
    expect(plan('vlc')).toMatchObject({ eng: 'expo-direct' });
    vlc.available = true;
    expect(plan('vlc')).toMatchObject({ eng: 'vlc', surface: 'vlc', playbackMode: 'direct' });
  });

  it('takes the original file even for what the platform player refuses', () => {
    vlc.available = true;
    nativeDirectPlayable.mockReturnValue(false);
    expect(plan('vlc')).toMatchObject({ eng: 'vlc', playbackMode: 'direct' });
  });

  it('is built with the resume point and never with the remux', () => {
    expect(createTvEngine(args('vlc'))).not.toBeNull();
    expect(vlc.args.at(-1)).toMatchObject({ item, startSec: 40, direct: true });
    expect(built.args).toHaveLength(0);
  });
});
