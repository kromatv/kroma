import { cleanup, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, type Mock, vi } from 'vitest';
import type { MovieView } from '#web/shared/lib/connection/api';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

interface Harness {
  pb: Record<string, unknown> | null;
  subs: Record<string, unknown> | null;
  filter: { mode: string; setMode: () => void; supported: boolean };
  filterGain: number | null;
  endedHandler: (() => void) | null;
  handlers: Record<string, () => void>;
  badge: string | null;
  statsInput: Record<string, unknown> | null;
  rememberAudio: Mock<(code: string) => void>;
}

/** The engine/subtitle surface the `useWebController` suites stub out. */
export const H: Harness = {
  pb: null,
  subs: null,
  filter: { mode: 'off', setMode: vi.fn(), supported: true },
  filterGain: null,
  endedHandler: null,
  handlers: {},
  badge: 'HDR',
  statsInput: null,
  rememberAudio: vi.fn<(code: string) => void>(),
};

function fakeVideo() {
  return {
    addEventListener: vi.fn((ev: string, h: () => void) => {
      H.handlers[ev] = h;
      if (ev === 'ended') {
        H.endedHandler = h;
      }
    }),
    removeEventListener: vi.fn(),
    requestPictureInPicture: vi.fn(() => Promise.resolve()),
  };
}

export function makePb(over: Record<string, unknown> = {}) {
  return {
    videoRef: { current: fakeVideo() },
    anchor: 0,
    audioIndex: 0,
    baseSec: 0,
    cur: 12,
    dur: 100,
    bufEnd: 40,
    playing: true,
    waiting: false,
    waitReason: null,
    failure: null,
    mode: 'direct',
    ready: true,
    useHls: false,
    aac: false,
    volume: 1,
    muted: false,
    rate: 1,
    fs: false,
    audioTracks: [{ index: 0, language: 'eng' }],
    hlsRef: { current: null },
    shakaRef: { current: null },
    enginePref: 'auto',
    setEnginePref: vi.fn(),
    togglePlay: vi.fn(),
    seekTo: vi.fn(),
    skip: vi.fn(),
    setVol: vi.fn(),
    toggleMute: vi.fn(),
    applyRate: vi.fn(),
    setAudio: vi.fn(),
    toggleFullscreen: vi.fn(),
    ...over,
  };
}

function makeSubs(over: Record<string, unknown> = {}) {
  return {
    subtitles: [{ index: 0, language: 'eng', codec: 'subrip', selectable: true }],
    activeIndex: null,
    setActive: vi.fn(),
    subtitleGen: {
      canCreate: false,
      canDelete: false,
      caps: null,
      pending: [],
      onCancel: vi.fn(),
      onDelete: vi.fn(),
      onStart: vi.fn(),
    },
    label: 'Off',
    ...over,
  };
}

export const item = {
  id: 'm1',
  stream: '/stream.m3u8',
  video: {},
  subs: [],
} as unknown as MovieView;

vi.doMock('#web/features/playback/controller/use-video-playback.hook', () => ({
  useVideoPlayback: () => H.pb,
}));
vi.doMock('#web/features/playback/subtitles/use-web-subtitles.hook', () => ({
  useWebSubtitles: () => H.subs,
}));
vi.doMock('#web/features/playback/stats/web-stats', () => ({
  buildWebStats: (s: Record<string, unknown>) => {
    H.statsInput = s;
    return { mode: 'stub' };
  },
}));
vi.doMock('@kromatv/ui', () => ({
  useAudioFilter: (_video: unknown, _key: string, gain: number) => {
    H.filterGain = gain;
    return H.filter;
  },
  useLocale: () => 'en',
  useT: () => (k: string) => k,
}));
// `refineTrackLang` stays REAL: a stubbed matcher would only assert the stub.
vi.doMock('@kromatv/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/core')>()),
  audioTrackLabel: () => 'English 5.1',
  pictureBadge: () => H.badge,
}));
vi.doMock('#web/shared/lib/settings/lang-pref.hook', () => ({
  useLangPrefs: () => ({ setAudio: H.rememberAudio }),
}));

const { useWebController } =
  await import('#web/features/playback/controller/use-web-controller.hook');

export function renderController(gain?: number) {
  const runtime = createWebTestRuntime({});
  return renderHook(() => useWebController(item, undefined, gain), {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(WebRuntimeProvider, { value: runtime }, children),
  });
}

/** Registers the per-test reset every `useWebController` suite shares. */
export function installHarness(): void {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ headers: { get: () => null } })),
    );
    H.endedHandler = null;
    H.handlers = {};
    H.badge = 'HDR';
    H.statsInput = null;
    H.filter = { mode: 'off', setMode: vi.fn(), supported: true };
    H.filterGain = null;
    H.pb = makePb();
    H.subs = makeSubs();
    H.rememberAudio.mockClear();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
}
