import { DeviceId } from '@kromatv/client';
import { CastReceiver } from '@kromatv/client/cast';
import type { ServerEvent } from '@kromatv/client/events';
import { MediaItem } from '@kromatv/client/media';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cast } from './cast-context';
import { applyCastEvent } from './cast-events';
import type { CastSetters } from './use-cast-held.hook';
import type { PositionBase } from './cast-position';

const SALON = DeviceId.parse('tv-salon-01');
const BEDROOM = DeviceId.parse('tv-bedroom-01');
const NOW = 1_750_000_000_000;

interface Held {
  receivers: CastReceiver[];
  activeId: DeviceId | null;
  error: Cast['error'];
  base: PositionBase | null;
}

const MATRIX = MediaItem.parse({
  id: 'it1',
  title: 'The Matrix',
  year: 1999,
  library: 'lib',
  kind: 'movie',
  container: 'mkv',
  addedAt: '2026-01-01T00:00:00Z',
  durationMs: 8_160_000,
  video: null,
  audio: null,
  audioTracks: [],
  subtitles: [],
  metadata: null,
  relPath: null,
  showId: null,
  showTitle: null,
  season: null,
  episode: null,
  episodeEnd: null,
  episodeTitle: null,
  files: [],
});

const playingAt = (positionMs: number) => ({
  item: MATRIX,
  positionMs,
  durationMs: 8_160_000,
  state: 'playing',
});

const tv = (id: DeviceId, name: string, positionMs?: number): CastReceiver =>
  CastReceiver.parse({
    id,
    name,
    platform: 'Apple TV',
    username: 'Max',
    network: 'LAN',
    nowPlaying: positionMs === undefined ? undefined : playingAt(positionMs),
  });

const beat = (receiverId: DeviceId): ServerEvent => ({
  type: 'cast.position',
  receiverId,
  positionMs: 90_000,
  bufferedMs: 120_000,
  durationMs: 8_160_000,
  state: 'paused',
});

function holding(start: Partial<Held>) {
  const held: Held = { receivers: [], activeId: null, error: null, base: null, ...start };
  const setter =
    <K extends keyof Held>(key: K) =>
    (next: Held[K] | ((was: Held[K]) => Held[K])) => {
      held[key] = typeof next === 'function' ? next(held[key]) : next;
    };
  const set: CastSetters = {
    receivers: setter('receivers'),
    activeId: setter('activeId'),
    error: setter('error'),
    base: setter('base'),
  };
  const onGone = vi.fn();
  const hear = (event: ServerEvent) => applyCastEvent(event, { set, onGone }, held.activeId);
  return { held, onGone, hear };
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});

describe('a television that says how it is', () => {
  it('takes the place of its own row, among others of the same name', () => {
    const { held, hear } = holding({ receivers: [tv(SALON, 'TV'), tv(BEDROOM, 'TV')] });

    hear({ type: 'cast.receiver', receiver: tv(SALON, 'TV', 1000) });

    expect(held.receivers).toEqual([tv(SALON, 'TV', 1000), tv(BEDROOM, 'TV')]);
  });

  it('joins the list by its name when it is new', () => {
    const { held, hear } = holding({ receivers: [tv(SALON, 'Salon')] });

    hear({ type: 'cast.receiver', receiver: tv(BEDROOM, 'Bedroom') });

    expect(held.receivers.map((row) => row.name)).toEqual(['Bedroom', 'Salon']);
  });

  it('moves the playhead when it is the one being driven', () => {
    const { held, hear } = holding({ activeId: SALON });

    hear({ type: 'cast.receiver', receiver: tv(SALON, 'Salon', 42_000) });

    expect(held.base).toEqual({ id: SALON, positionMs: 42_000, playing: true, at: NOW });
  });

  it('leaves the playhead alone when it is another one', () => {
    const { held, hear } = holding({ activeId: BEDROOM });

    hear({ type: 'cast.receiver', receiver: tv(SALON, 'Salon', 42_000) });

    expect(held.base).toBeNull();
  });
});

describe('a position beat', () => {
  it('moves the row it is about, and the playhead of the driven television', () => {
    const { held, hear } = holding({
      receivers: [tv(BEDROOM, 'Bedroom', 5000), tv(SALON, 'Salon', 5000)],
      activeId: SALON,
    });

    hear(beat(SALON));

    expect(held.receivers[0]).toEqual(tv(BEDROOM, 'Bedroom', 5000));
    expect(held.receivers[1]?.nowPlaying).toMatchObject({
      item: { title: 'The Matrix' },
      positionMs: 90_000,
      bufferedMs: 120_000,
      state: 'paused',
    });
    expect(held.base).toMatchObject({ id: SALON, positionMs: 90_000, playing: false });
  });

  it('says nothing about a row that is not known to be playing', () => {
    const { held, hear } = holding({ receivers: [tv(SALON, 'Salon')], activeId: BEDROOM });

    hear(beat(SALON));

    expect(held.receivers).toEqual([tv(SALON, 'Salon')]);
    expect(held.base).toBeNull();
  });
});

describe('a television that leaves', () => {
  it('loses its row and has the list fetched again', () => {
    const { held, onGone, hear } = holding({
      receivers: [tv(BEDROOM, 'Bedroom'), tv(SALON, 'Salon')],
    });

    hear({ type: 'cast.receiver.gone', receiverId: SALON });

    expect(held.receivers).toEqual([tv(BEDROOM, 'Bedroom')]);
    expect(onGone).toHaveBeenCalledTimes(1);
  });
});

describe('a television that lets this remote go', () => {
  it('is no longer driven, and the screen is told why', () => {
    const { held, hear } = holding({ activeId: SALON });

    hear({ type: 'cast.kicked', receiverId: SALON });

    expect(held).toMatchObject({ activeId: null, error: 'cast.kicked' });
  });

  it('leaves another selection as it is', () => {
    const { held, hear } = holding({ activeId: BEDROOM });

    hear({ type: 'cast.kicked', receiverId: SALON });

    expect(held.activeId).toBe(BEDROOM);
  });
});

it('ignores what is not about casting', () => {
  const { held, onGone, hear } = holding({ receivers: [tv(SALON, 'Salon')], activeId: SALON });

  hear({ type: 'hello', version: '1.0.0' });

  expect(held).toEqual({
    receivers: [tv(SALON, 'Salon')],
    activeId: SALON,
    error: null,
    base: null,
  });
  expect(onGone).not.toHaveBeenCalled();
});
