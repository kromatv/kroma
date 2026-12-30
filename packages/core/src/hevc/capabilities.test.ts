import { afterEach, describe, expect, it, vi } from 'vitest';

const rn = vi.hoisted(() => ({
  os: 'web' as 'ios' | 'android' | 'linux' | 'macos' | 'windows' | 'web',
}));
vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return rn.os;
    },
  },
}));

import {
  type AudioCapabilities,
  capabilities,
  decodableAudioCodecs,
  decodableVideoCodecs,
  detectCapabilities,
  type HdrCapabilities,
  type PlaybackCapabilities,
} from './capabilities';

type G = Record<string, unknown>;
const g = globalThis as unknown as G;

afterEach(() => {
  for (const k of ['tizen', 'webOS', 'MediaSource', 'matchMedia', 'document']) {
    delete g[k];
  }
});

function asReactNative<T>(os: 'ios' | 'android' | 'linux' | 'macos' | 'windows', fn: () => T): T {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { product: 'ReactNative', userAgent: '' },
    configurable: true,
  });
  rn.os = os;
  try {
    return fn();
  } finally {
    rn.os = 'web';
    if (real) {
      Object.defineProperty(globalThis, 'navigator', real);
    }
  }
}

const NO_AUDIO: AudioCapabilities = {
  aac: false,
  ac3: false,
  eac3: false,
  dts: false,
  truehd: false,
  flac: false,
  opus: false,
  mp3: false,
  vorbis: false,
};

const ALL_AUDIO: AudioCapabilities = {
  aac: true,
  ac3: true,
  eac3: true,
  dts: true,
  truehd: true,
  flac: true,
  opus: true,
  mp3: true,
  vorbis: true,
};

const NO_HDR: HdrCapabilities = {
  hdr10: false,
  hdr10Plus: false,
  dolbyVision: false,
  hlg: false,
};

const FFPROBE_NAMES = ['aac', 'ac3', 'eac3', 'dts', 'truehd', 'flac', 'opus', 'mp3', 'vorbis'];

const caps = (audio: Partial<AudioCapabilities>): PlaybackCapabilities => ({
  hevc: false,
  hevc10bit: false,
  h264: false,
  h26410bit: false,
  av1: false,
  vp9: false,
  hdr: NO_HDR,
  audio: { ...NO_AUDIO, ...audio },
  source: 'unknown',
});

const videoCaps = (video: Partial<PlaybackCapabilities>): PlaybackCapabilities => ({
  ...caps({}),
  ...video,
});

describe('detectCapabilities (node baseline: no DOM, no MediaSource)', () => {
  it('reports nothing decodable and a bare-video-element source', () => {
    const detected = detectCapabilities();
    expect(detected.hevc).toBe(false);
    expect(detected.hevc10bit).toBe(false);
    expect(detected.h264).toBe(false);
    expect(detected.av1).toBe(false);
    expect(detected.hdr).toEqual(NO_HDR);
    expect(detected.source).toBe('videoElement');
    expect(detected.audio.aac).toBe(false);
    expect(detected.audio.dts).toBe(false);
  });

  it('probes a runtime that has no navigator to read a user agent from', () => {
    const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true });
    try {
      expect(detectCapabilities().source).toBe('videoElement');
    } finally {
      if (real) {
        Object.defineProperty(globalThis, 'navigator', real);
      }
    }
  });
});

describe('detectCapabilities (TV platforms)', () => {
  it('treats Tizen as fully hardware-capable (platform-tv)', () => {
    g.tizen = {};
    const detected = detectCapabilities();
    expect(detected.source).toBe('platform-tv');
    expect(detected).toMatchObject({
      hevc: true,
      hevc10bit: true,
      h264: true,
      h26410bit: false,
      av1: false,
      vp9: true,
      hdr: { hdr10: true, hdr10Plus: true, dolbyVision: true, hlg: true },
    });
    expect(detected.audio).toMatchObject({
      aac: true,
      ac3: true,
      eac3: true,
      dts: true,
      truehd: true,
    });
  });

  it('claims AV1 for a television that opens it', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0)' });
    vi.stubGlobal('MediaSource', { isTypeSupported: () => true });

    const detected = detectCapabilities();

    expect(detected).toMatchObject({ source: 'platform-tv', av1: true });
  });

  it('treats webOS as platform-tv', () => {
    g.webOS = {};
    expect(detectCapabilities().source).toBe('platform-tv');
  });
});

describe('detectCapabilities (React Native)', () => {
  it('withholds DTS and TrueHD from Apple, which AVPlayer cannot decode', () => {
    const audio = asReactNative('ios', () => detectCapabilities().audio);
    expect(audio).toEqual({
      aac: true,
      ac3: true,
      eac3: true,
      dts: false,
      truehd: false,
      flac: true,
      opus: true,
      mp3: true,
      vorbis: true,
    });
  });

  it('keeps DTS and TrueHD on Android, which bundles the ffmpeg decoders', () => {
    const audio = asReactNative('android', () => detectCapabilities().audio);
    expect(audio).toEqual({
      aac: true,
      ac3: true,
      eac3: true,
      dts: true,
      truehd: true,
      flac: true,
      opus: true,
      mp3: true,
      vorbis: true,
    });
  });

  it('reports platform-tv on both, since neither probes a video element', () => {
    expect(asReactNative('ios', () => detectCapabilities().source)).toBe('platform-tv');
    expect(asReactNative('android', () => detectCapabilities().source)).toBe('platform-tv');
  });

  it.each(['linux', 'macos', 'windows'] as const)(
    'knows the player inside the %s app, down to the hdr it draws',
    (os) => {
      const player = asReactNative(os, () => detectCapabilities());

      expect(player).toMatchObject({ av1: true, h26410bit: true, hdr: { dolbyVision: false } });
    },
  );

  it('leaves the TV browsers alone: Tizen still claims every codec', () => {
    g.tizen = {};
    expect(detectCapabilities().audio).toMatchObject({ dts: true, truehd: true });
  });
});

describe('decodableAudioCodecs', () => {
  it('names only the codecs the set marks decodable', () => {
    expect(decodableAudioCodecs(caps({ aac: true, eac3: true, mp3: true }))).toEqual([
      'aac',
      'eac3',
      'mp3',
    ]);
  });

  it('names nothing when the device decodes nothing', () => {
    expect(decodableAudioCodecs(caps({}))).toEqual([]);
  });

  it('spells every codec the way ffprobe does, so the server matches it', () => {
    expect(decodableAudioCodecs(caps(ALL_AUDIO))).toEqual(FFPROBE_NAMES);
  });

  it('emits names the server can split on a comma and compare verbatim', () => {
    for (const codec of decodableAudioCodecs(caps(ALL_AUDIO))) {
      expect(codec).toBe(codec.trim().toLowerCase());
      expect(codec).not.toContain(',');
    }
  });

  it('falls back to the cached capabilities of this runtime', () => {
    expect(decodableAudioCodecs()).toEqual([]);
  });

  it('names what an Apple runtime can actually decode', () => {
    const list = asReactNative('ios', () => decodableAudioCodecs(detectCapabilities()));
    expect(list).not.toContain('dts');
    expect(list).not.toContain('truehd');
    expect(list).toContain('eac3');
  });
});

describe('decodableVideoCodecs', () => {
  it('leaves AV1 out on a television, whose player is only known to open it as a file', () => {
    const set = videoCaps({ h264: true, av1: true, source: 'platform-tv' });

    expect(decodableVideoCodecs(set)).toEqual(['h264']);
  });

  it('names only the codecs the set marks decodable', () => {
    expect(decodableVideoCodecs(videoCaps({ h264: true, vp9: true }))).toEqual(['h264', 'vp9']);
  });

  it('names nothing when the device decodes nothing', () => {
    expect(decodableVideoCodecs(videoCaps({}))).toEqual([]);
  });

  it('spells every codec the way ffprobe does, so the server matches it', () => {
    const all = videoCaps({ hevc: true, hevc10bit: true, h264: true, av1: true, vp9: true });
    expect(decodableVideoCodecs(all)).toEqual(['hevc', 'h264', 'av1', 'vp9']);
  });

  it('emits names the server can split on a comma and compare verbatim', () => {
    const all = videoCaps({ hevc: true, h264: true, av1: true, vp9: true });
    for (const codec of decodableVideoCodecs(all)) {
      expect(codec).toBe(codec.trim().toLowerCase());
      expect(codec).not.toContain(',');
    }
  });

  it('names the H.264 depth, which is a declaration, and no other flag', () => {
    const all = videoCaps({
      hevc: true,
      hevc10bit: true,
      h264: true,
      h26410bit: true,
      av1: true,
      vp9: true,
      hdr: { hdr10: true, hdr10Plus: true, dolbyVision: true, hlg: true },
    });
    expect(decodableVideoCodecs(all)).toEqual(['hevc', 'h264', 'h26410bit', 'av1', 'vp9']);
    expect(decodableVideoCodecs(all)).not.toContain('hevc10bit');
    expect(decodableVideoCodecs(all)).not.toContain('hdr');
  });

  it('withholds hevc entirely where its 10-bit profile is out of reach', () => {
    expect(decodableVideoCodecs(videoCaps({ hevc: true, hevc10bit: false }))).toEqual([]);
    expect(decodableVideoCodecs(videoCaps({ hevc: true, hevc10bit: false, h264: true }))).toEqual([
      'h264',
    ]);
  });

  it('withholds the H.264 depth from a runtime that draws only one of its profiles', () => {
    g.MediaSource = { isTypeSupported: (t: string) => t.includes('avc1.6E') };

    expect(detectCapabilities().h26410bit).toBe(false);
  });

  it('names the H.264 depth for a runtime that draws both of its profiles', () => {
    g.MediaSource = {
      isTypeSupported: (t: string) => t.includes('avc1.6E') || t.includes('avc1.F4'),
    };

    expect(decodableVideoCodecs(detectCapabilities())).toContain('h26410bit');
  });

  it('falls back to the cached capabilities of this runtime', () => {
    expect(decodableVideoCodecs()).toEqual([]);
  });

  it('names what a TV runtime can actually decode', () => {
    g.tizen = {};
    expect(decodableVideoCodecs(detectCapabilities())).toEqual(['hevc', 'h264', 'vp9']);
  });
});

describe('detectCapabilities (browser detection paths)', () => {
  it('detects codecs via MediaSource.isTypeSupported and reports a mediaSource source', () => {
    g.MediaSource = { isTypeSupported: (t: string) => t.includes('hvc1') || t.includes('mp4a') };
    const detected = detectCapabilities();
    expect(detected.hevc).toBe(true);
    expect(detected.source).toBe('mediaSource');
    expect(detected.audio.aac).toBe(true);
    expect(detected.audio.ac3).toBe(false); // ac-3 not advertised by the stub
  });

  it('finds FLAC in whichever container the browser plays it in', () => {
    g.MediaSource = { isTypeSupported: (t: string) => t === 'audio/ogg; codecs="flac"' };
    const ogg = detectCapabilities().audio.flac;
    g.MediaSource = { isTypeSupported: (t: string) => t.includes('fLaC') };
    const mp4 = detectCapabilities().audio.flac;

    expect(ogg).toBe(true);
    expect(mp4).toBe(true);
  });

  it('falls back to a <video> element canPlayType when there is no MediaSource', () => {
    g.document = {
      createElement: () => ({ canPlayType: (t: string) => (t.includes('avc1') ? 'probably' : '') }),
    };
    const detected = detectCapabilities();
    expect(detected.h264).toBe(true);
    expect(detected.hevc).toBe(false);
    expect(detected.source).toBe('videoElement');
  });

  it('detects HDR through matchMedia', () => {
    g.matchMedia = (q: string) => ({ matches: q.includes('dynamic-range: high') });
    expect(detectCapabilities().hdr).toEqual({
      hdr10: true,
      hdr10Plus: false,
      dolbyVision: false,
      hlg: true,
    });
  });

  it('accepts the video-dynamic-range spelling a TV browser answers instead', () => {
    g.matchMedia = (q: string) => ({ matches: q.includes('video-dynamic-range: high') });
    expect(detectCapabilities().hdr.hdr10).toBe(true);
  });

  it('reports no HDR when neither query matches', () => {
    g.matchMedia = () => ({ matches: false });
    expect(detectCapabilities().hdr).toEqual(NO_HDR);
  });

  it('probes Dolby Vision like a codec, because it needs a decoder and not a panel', () => {
    g.matchMedia = () => ({ matches: false });
    g.MediaSource = { isTypeSupported: (t: string) => t.includes('dvh1') };

    const detected = detectCapabilities();

    expect(detected.hdr.dolbyVision).toBe(true);
    expect(detected.hdr.hdr10).toBe(false);
  });
});

describe('capabilities (cached)', () => {
  it('memoizes the first detection and ignores later global changes', () => {
    const first = capabilities();
    expect(capabilities()).toBe(first);
    g.tizen = {};
    expect(capabilities()).toBe(first);
    expect(capabilities().source).toBe('videoElement');
  });
});

describe('explicit decoder frame ceilings', () => {
  it('carries a ceiling into a native or browser capability value', () => {
    const limits = { hevc: { width: 1920, height: 1920 } };
    expect(asReactNative('android', () => detectCapabilities(limits)).frameLimits).toEqual(limits);
    expect(detectCapabilities(limits).frameLimits).toEqual(limits);
  });
  it('keeps independent ceilings from changing the default runtime snapshot', () => {
    const before = capabilities();
    const a = detectCapabilities({ hevc: { width: 1920, height: 1920 } });
    const b = detectCapabilities({ hevc: { width: 3840, height: 2160 } });
    expect(a.frameLimits?.hevc?.width).toBe(1920);
    expect(b.frameLimits?.hevc?.width).toBe(3840);
    expect(capabilities()).toBe(before);
    expect(before.frameLimits).toBeUndefined();
    expect(Object.isFrozen(before.audio)).toBe(true);
  });
});
