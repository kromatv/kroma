// @vitest-environment jsdom

import { ItemId, type MediaItem } from '@kromatv/client/media';
import type { Cast } from '@kromatv/ui';
import { act, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FilmAhead } from '#web/features/playback/ahead/film-ahead.component';
import { setWebEnginePref } from '#web/features/playback/engine/engine-pref';
import { castSession, mediaItem, receiver } from '#web/shared/lib/cast/cast.fixture';
import { person, showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import { mediaFile } from '#web/shared/ui/media/file.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const seen = vi.hoisted((): { cast: Cast | null; prepareShaka: () => void } => ({
  cast: null,
  prepareShaka: vi.fn(),
}));

vi.mock('@kromatv/ui', async (importOriginal) => {
  const kit = await importOriginal<typeof import('@kromatv/ui')>();
  return { ...kit, useCast: () => seen.cast ?? kit.useCast() };
});

vi.mock('#web/features/playback/engine/shaka-engine', () => ({ prepareShaka: seen.prepareShaka }));

const FILM = ItemId.parse('it1');
const PLAIN_MP4: Partial<MediaItem> = {
  container: 'mp4',
  video: { codec: 'h264', bitDepth: 8, width: 1280, height: 720, hdr: false },
  audio: { index: 0, codec: 'aac', channels: 2, language: null, default: true },
};
const FAR_MS = 300;
const SETTLED_MS = 400;

let server = 0;

beforeEach(() => {
  server += 1;
  seen.cast = null;
  setWebEnginePref('shaka');
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

interface Server {
  roundTripMs?: number;
  item?: Partial<MediaItem>;
  positionMs?: number;
}

const placeAt = (positionMs: number) => ({
  itemId: 'it1',
  positionMs,
  durationMs: 600_000,
  updatedAt: '2026-01-01T00:00:00Z',
  resumable: positionMs > 0,
});

function serving(far: Server = {}) {
  const { roundTripMs = FAR_MS, item } = far;
  const asked: URL[] = [];
  const answers: Record<string, () => unknown> = {
    '/api/items/it1': () => mediaItem(item),
    '/api/items/it1/following': () => [],
    '/api/progress/it1': () => placeAt(far.positionMs ?? 0),
    '/api/health': () => ({ status: 'ok' }),
  };
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    asked.push(url);
    await new Promise((answered, giveUp) => {
      setTimeout(answered, roundTripMs);
      init?.signal?.addEventListener('abort', giveUp);
    });
    const answer = answers[url.pathname];
    return answer ? Response.json(answer()) : new Response(null, { status: 404 });
  });
  return () => asked.filter(({ pathname }) => pathname.endsWith('/parts/first'));
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function arrive() {
  const runtime = createWebTestRuntime({ baseUrl: `https://home-${server}.test` });
  await showOnStage(<FilmAhead id={FILM} />, { runtime, auth: { user: person('ana') } });
}

async function show() {
  await arrive();
  await pass(SETTLED_MS);
  await pass(1000);
  await pass(2000);
}

it('asks a server far away for the beginning of the film before Play', async () => {
  const beginnings = serving();

  await show();

  expect(beginnings().map(({ pathname }) => pathname)).toEqual([
    '/api/items/it1/hls/aac/0/0/parts/first',
  ]);
  expect(beginnings()[0]?.searchParams.get('ahead')).toBe('1');
});

it('asks from where the viewer left the film', async () => {
  const beginnings = serving({ positionMs: 90_000 });

  await show();

  expect(beginnings()[0]?.pathname).toBe('/api/items/it1/hls/aac/90/0/parts/first');
});

it('asks for it as well when a busy line keeps the server from saying how far it is', async () => {
  const beginnings = serving({ roundTripMs: 4000 });

  await show();
  await pass(10_000);

  expect(beginnings()).toHaveLength(1);
});

it('asks from the new place once the film was watched on another device', async () => {
  const viewed = { positionMs: 90_000 };
  const beginnings = serving(viewed);
  await show();

  viewed.positionMs = 200_000;
  await pass(46_000);

  expect(beginnings().map(({ pathname }) => pathname)).toEqual([
    '/api/items/it1/hls/aac/90/0/parts/first',
    '/api/items/it1/hls/aac/200/0/parts/first',
  ]);
});

it('gets the player ready and no film where the server is near', async () => {
  const beginnings = serving({ roundTripMs: 20 });

  await show();

  expect(seen.prepareShaka).toHaveBeenCalled();
  expect(beginnings()).toEqual([]);
});

it.each([
  ['asks for a film of 25 Mb/s', 25_000_000, 1],
  ['leaves alone one that weighs more', 25_000_001, 0],
])('%s', async (_name, size, asked) => {
  const beginnings = serving({ item: { files: [mediaFile({ size, durationMs: 8000 })] } });

  await show();

  expect(beginnings()).toHaveLength(asked);
});

it('asks for a film the browser could open as a file, too', async () => {
  setWebEnginePref('auto');
  const beginnings = serving({ item: PLAIN_MP4 });

  await show();

  expect(beginnings()).toHaveLength(1);
});

it('leaves alone a film the browser plays as it is', async () => {
  setWebEnginePref('direct');
  const beginnings = serving();

  await show();

  expect(beginnings()).toEqual([]);
});

it('does nothing for a page that was only passed by', async () => {
  const beginnings = serving();

  await arrive();
  await pass(SETTLED_MS - 1);
  cleanup();
  await pass(3000);

  expect(beginnings()).toEqual([]);
});

it('does nothing while a television is driven', async () => {
  seen.cast = castSession({ active: receiver() });
  const beginnings = serving();

  await show();

  expect(beginnings()).toEqual([]);
});
