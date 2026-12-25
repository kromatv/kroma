import type { KromaEventsOptions } from '@kromatv/client/events';
import { MediaItem } from '@kromatv/client/media';
import { type PlaybackPing, PlaybackSessionId } from '@kromatv/client/playback';
import { createQueryClient, type QueryClient as Kroma } from '@kromatv/client/query';
import { fakeClient } from '@kromatv/client/test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { vi } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import type { HeldPosition } from '#mobile/lib/progress';
import * as positions from '#mobile/lib/progress/positions';
import type { HeartbeatSnapshot } from './heartbeat';

export const trail: string[] = [];
export const beats: PlaybackPing[] = [];
export const phone: { modelName: string | null; OS: string } = { modelName: 'Pixel 9', OS: 'ios' };

vi.doMock('expo-device', () => ({
  get modelName() {
    return phone.modelName;
  },
}));
vi.doMock('react-native', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-native')>()),
  Platform: {
    get OS() {
      return phone.OS;
    },
  },
}));
vi.doMock('@kromatv/client/events', () => ({
  KromaEvents: class {
    constructor(url: string, options: KromaEventsOptions) {
      trail.push(`listen ${url}`);
      stage.events = options;
    }
    connect = () => trail.push('connect');
    close = () => trail.push('hang up');
  },
}));
vi.doMock('#mobile/lib/progress', () => ({
  ...positions,
  useProgressQueue: () => ({
    remember: ({ itemId, positionMs, durationMs, reachedEnd }: HeldPosition) =>
      trail.push(`remember ${itemId} ${positionMs}/${durationMs}${reachedEnd ? ' ended' : ''}`),
    settle: (id: string) => trail.push(`settle ${id}`),
  }),
}));

const { useHeartbeat } = await import('./use-heartbeat.hook');

export const HEAT = MediaItem.parse({ ...movie([]), id: 'heat' });
export const RONIN = MediaItem.parse({ ...movie([]), id: 'ronin' });

export const playing = {
  positionSec: 60,
  durationSec: 7200,
  playing: true,
  waiting: false,
  mode: 'direct',
  aac: false,
  audioLang: 'fr',
  subtitleLang: 'en',
} as const;

export const willing = {
  ping: () => Promise.resolve(),
  save: () => Promise.resolve({ watched: false }),
  stop: () => Promise.resolve(),
};

interface Stage {
  shown: HeartbeatSnapshot;
  server: typeof willing;
  events: KromaEventsOptions;
}

export const stage: Stage = { shown: playing, server: willing, events: {} };

export function clientOf(name: string): Kroma {
  const baseUrl = `http://${name}`;
  return Object.assign(
    fakeClient({
      playback: {
        ping: (beat) => {
          beats.push(beat);
          trail.push(`${name} ping ${beat.itemId} ${beat.state}`);
          return stage.server.ping();
        },
        save: (id, at, of) => {
          trail.push(`${name} save ${id} ${at}/${of}`);
          return stage.server.save();
        },
        stop: (id) => {
          trail.push(`${name} stop ${id === beats[0]?.sessionId ? 'first' : 'later'}`);
          return stage.server.stop();
        },
      },
    }),
    { baseUrl, sessionToken: `${name} token`, query: createQueryClient({ baseUrl }).query },
  );
}

export const HOME = clientOf('home');

/** What the app draws while the title plays. */
export const cache = new QueryClient();

const wrapper = ({ children }: { children?: ReactNode }) =>
  createElement(QueryClientProvider, { client: cache }, children);

export function watch(onTerminated?: (message: string) => void) {
  return renderHook(
    ({ client, item }) => useHeartbeat({ client, item, snapshot: () => stage.shown, onTerminated }),
    { initialProps: { client: HOME, item: HEAT }, wrapper },
  );
}

export function sayStop(): void {
  const sessionId = beats[0]?.sessionId ?? PlaybackSessionId.parse('none');
  stage.events.onEvent?.({ type: 'playback.terminate', sessionId, message: 'bed time' });
}

export const later = (ms: number) => vi.advanceTimersByTimeAsync(ms);

export function heard(): string[] {
  return trail.splice(0);
}

/** A server that answers, a phone that plays, and nothing told yet. */
export function resetHeartbeat(): void {
  vi.useFakeTimers();
  trail.length = 0;
  beats.length = 0;
  cache.clear();
  stage.shown = playing;
  stage.server = willing;
  Object.assign(phone, { modelName: 'Pixel 9', OS: 'ios' });
}
