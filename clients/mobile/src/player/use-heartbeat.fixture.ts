// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import type { KromaEventsOptions } from '@kromatv/client/events';
import { MediaItem } from '@kromatv/client/media';
import { type PlaybackPing, PlaybackSessionId } from '@kromatv/client/playback';
import { fakeClient } from '@kromatv/client/test';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';
import type { ProgressQueueApi } from '#mobile/lib/progress';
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
  useProgressQueue: () => ({
    remember: (...[id, at, of, ended]: Parameters<ProgressQueueApi['remember']>) =>
      trail.push(`remember ${id} ${at}/${of}${ended ? ' ended' : ''}`),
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
  /** What the player shows when the heartbeat reads it. */
  shown: HeartbeatSnapshot;
  server: typeof willing;
  /** What the heartbeat handed to the socket. */
  events: KromaEventsOptions;
}

export const stage: Stage = { shown: playing, server: willing, events: {} };

export function clientOf(name: string): KromaClient {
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
    { baseUrl: `http://${name}`, sessionToken: `${name} token` },
  );
}

export const HOME = clientOf('home');

export function watch(onTerminated?: (message: string) => void) {
  return renderHook(
    ({ client, item }) => useHeartbeat({ client, item, snapshot: () => stage.shown, onTerminated }),
    { initialProps: { client: HOME, item: HEAT } },
  );
}

export const sleep = (ms: number) => vi.setSystemTime(Date.now() + ms);

export function sayStop(sessionId = beats[0]?.sessionId ?? PlaybackSessionId.parse('none')): void {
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
  stage.shown = playing;
  stage.server = willing;
  Object.assign(phone, { modelName: 'Pixel 9', OS: 'ios' });
}
