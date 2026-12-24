import { MediaItem } from '@kromatv/client/media';
import { DEFAULT_SUB_APPEARANCE } from '@kromatv/ui';
import { onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { vi } from 'vitest';
import { dub, movie } from '#mobile/lib/downloads/media-item.fixture';
import { touch } from './gestures.fixture';

vi.doMock('expo-haptics', () => ({
  impactAsync: () => Promise.resolve(),
  ImpactFeedbackStyle: {},
}));
vi.doMock('expo-image', () => ({ Image: () => null }));
vi.doMock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
vi.doMock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 10, right: 20, bottom: 30, left: 40 }),
}));
vi.doMock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.doMock('#mobile/lib/session', () => ({
  useClient: () => ({ media: { artwork: { backdropFor: () => null, posterFor: () => null } } }),
}));
vi.doMock('#mobile/player/use-player-chapters.hook', () => ({ usePlayerChapters: () => [] }));
vi.doMock('#mobile/player/room/room-chrome.component', () => ({
  RoomActions: () => null,
  RoomFaces: () => null,
  RoomOverlay: () => null,
  OutsideRoom: ({ children }: { children: ReactNode }) => children,
}));
vi.doMock('@kromatv/app', () => ({ AirPlayStage: () => <span>on another screen</span> }));

const { PlayerChrome } = await import('./player-chrome.component');

type Chrome = ComponentProps<typeof PlayerChrome>;

export const FILM = MediaItem.parse({
  ...movie([dub(0, 'fr'), dub(1, 'en')]),
  id: 'heat',
  durationMs: 7_200_000,
  markers: [
    { kind: 'intro', startMs: 60_000, endMs: 90_000 },
    { kind: 'credits', startMs: 7_000_000, endMs: 7_200_000 },
  ],
});

export const NEXT = MediaItem.parse({ ...FILM, id: 'heat-2', title: 'Heat 2' });

/** A film ten minutes in, whose every command is a spy. */
export function filmEngine(over: Partial<Chrome['engine']> = {}): Chrome['engine'] {
  return {
    cur: 600,
    dur: 7200,
    buffered: 700,
    playing: true,
    waiting: false,
    ready: true,
    failed: false,
    endedNonce: 0,
    mode: 'direct',
    audioIndex: 0,
    filter: 'off',
    offline: false,
    localAudio: [],
    rate: 1,
    togglePlay: vi.fn(),
    seekTo: vi.fn(),
    skip: vi.fn(),
    setAudio: vi.fn(),
    setFilter: vi.fn(),
    setRate: vi.fn(),
    positionSec: () => 600,
    shutdown: vi.fn(),
    ...over,
  };
}

/** Draws a film's chrome in fullscreen, with what `props` change. */
export function openChrome(props: Partial<Chrome> = {}) {
  const chrome: Chrome = {
    engine: filmEngine(),
    item: FILM,
    cue: '',
    appearance: DEFAULT_SUB_APPEARANCE,
    statsOn: false,
    onToggleStats: vi.fn(),
    fill: false,
    onZoom: vi.fn(),
    onBack: vi.fn(),
    onOpenSheet: vi.fn(),
    ...props,
  };
  render(onScreen(<PlayerChrome {...chrome} />));
  return chrome;
}

export const button = (name: string) => screen.queryByRole('button', { name });

export const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

export const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

export const doubleTapPicture = (x: number) => touch('doubleTap', 'onDeactivate', { x });

export const dragBar = () => {
  touch('pan', 'onBegin');
  touch('pan', 'onDeactivate');
  touch('pan', 'onFinalize');
};
