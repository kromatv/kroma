// @vitest-environment jsdom

import type { MediaItem } from '@kromatv/client/media';
import type { PlayerEngineKind } from '@kromatv/core';
import { fakeVideo } from '@kromatv/core/test';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useJumpAhead } from '#web/features/playback/ahead/use-jump-ahead.hook';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { mediaFile } from '#web/shared/ui/media/file.fixture';

const hold = vi.hoisted(() => ({ isFar: true }));

vi.mock('@kromatv/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/core')>()),
  isKnownFarAway: () => hold.isFar,
}));
vi.mock('#web/shared/lib/providers/web-runtime', async (importOriginal) => {
  const { runtimeModule } = await import('#web/shared/lib/providers/web-runtime.fixture');
  return runtimeModule(await importOriginal(), { baseUrl: 'https://home.test' });
});

const STARTS_AT = 100;
const IN = { from: 0, to: 60 };

interface Watching {
  item?: Partial<MediaItem>;
  kind?: PlayerEngineKind;
  paused?: boolean;
  bufEnd?: number;
}

function watching({ item, kind = 'web-mse', paused = false, bufEnd = 160 }: Watching = {}) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', (url: string, { signal }: RequestInit) => {
    asked.push(new URL(url).pathname);
    return new Promise((_, giveUp) => {
      signal?.addEventListener('abort', () => {
        asked.push('given up');
        giveUp(signal.reason);
      });
    });
  });
  const video = fakeVideo({ paused });
  video.setBuffered([[IN.from, IN.to]]);
  const { result, unmount } = renderHook(() =>
    useJumpAhead({
      videoRef: { current: video.el },
      item: mediaItem(item),
      stream: {
        decision: { kind, aacMaster: false },
        throughShaka: true,
        audioIndex: 0,
        baseSec: STARTS_AT,
        isWhole: false,
      },
      cur: STARTS_AT,
      bufEnd,
    }),
  );
  return { asked, unmount, aimAt: (sec: number | null) => result.current(sec) };
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

const from = (sec: number) => `/api/items/it1/hls/copy/${sec}/0/parts/first`;

beforeEach(() => {
  hold.isFar = true;
  vi.useFakeTimers();
});

afterEach(() => pass(600_000));

it('asks for the film from where the pointer stays on the seek bar', async () => {
  const { asked, aimAt } = watching();

  aimAt(400);
  await pass(99);
  expect(asked).toEqual([]);
  await pass(1);

  expect(asked).toEqual([from(400)]);
});

it('asks for no place the pointer only passes over', async () => {
  const { asked, aimAt } = watching();

  aimAt(400);
  await pass(50);
  aimAt(500);
  await pass(50);
  aimAt(600);
  await pass(100);

  expect(asked).toEqual([from(600)]);
});

it('gives a place up for the next one', async () => {
  const { asked, aimAt } = watching();
  aimAt(400);
  await pass(100);

  aimAt(500);
  await pass(100);

  expect(asked).toEqual([from(400), 'given up', from(500)]);
});

it('gives a place up some time after the pointer left the bar', async () => {
  const { asked, aimAt } = watching();
  aimAt(400);
  await pass(100);

  aimAt(null);
  await pass(2999);
  expect(asked).toEqual([from(400)]);
  await pass(1);

  expect(asked).toEqual([from(400), 'given up']);
});

it('asks for nothing once the player closed', async () => {
  const { asked, aimAt, unmount } = watching();
  aimAt(400);

  unmount();
  await pass(100);

  expect(asked).toEqual([]);
});

it.each<[string, Watching, number]>([
  ['is in already', {}, 150],
  ['is wanted while little of the film is in', { bufEnd: 109 }, 400],
  ['is wanted of a paused film', { paused: true }, 400],
  ['is wanted of a file played as it is', { kind: 'direct' }, 400],
  ['weighs too much', { item: { files: [mediaFile({ durationMs: 1000, size: 4_000_000 })] } }, 400],
])('asks for nothing that %s', async (_, over, sec) => {
  const { asked, aimAt } = watching(over);

  aimAt(sec);
  await pass(1000);

  expect(asked).toEqual([]);
});

it('leaves the film alone for someone near the server', async () => {
  hold.isFar = false;
  const { asked, aimAt } = watching();

  aimAt(400);
  await pass(1000);

  expect(asked).toEqual([]);
});
