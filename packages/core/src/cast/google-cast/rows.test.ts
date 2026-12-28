import { describe, expect, it } from 'vitest';
import type { GoogleCastSnapshot } from './bridge';
import {
  connectedRowId,
  deviceOfRow,
  googleCastRowId,
  googleCastRows,
  isGoogleCastReceiver,
  isGoogleCastRowId,
} from './rows';
import { castItem, keyOnly, mediaStatus } from './testing';

const SALON = { id: 'chromecast-1', name: 'Salon', model: null };
const KITCHEN = { id: 'b8:27 eb/42', name: 'Kitchen', model: 'Nest Hub' };

function snapshot(over: Partial<GoogleCastSnapshot> = {}): GoogleCastSnapshot {
  return { available: true, devices: [], connected: null, media: null, ...over };
}

const SHOWN = { item: castItem(), choice: { audioIndex: 1, subtitleIndex: 0 } };

function rows(over: Partial<GoogleCastSnapshot> = {}, shown: typeof SHOWN | null = null) {
  return googleCastRows({
    snapshot: snapshot(over),
    shown,
    playhead: { positionMs: 42_000, playing: true, at: 0 },
    loading: false,
    t: keyOnly,
  });
}

describe('googleCastRows', () => {
  it('lists nothing while no Cast device is in reach', () => {
    expect(rows({ available: false })).toEqual([]);
  });

  it('lists one chooser row in a browser, named Google Cast', () => {
    expect(rows()).toEqual([
      {
        id: 'googlecast.browser',
        name: 'cast.googleCast',
        platform: 'googlecast',
        username: '',
        network: 'LAN',
        controllers: [],
        asleep: false,
      },
    ]);
  });

  it('names the chooser row after the device once a session is open', () => {
    expect(rows({ connected: SALON }).map((r) => r.name)).toEqual(['Salon']);
  });

  it('names a device that gave no name Google Cast', () => {
    const unnamed = { ...SALON, name: '' };

    expect(rows({ connected: unnamed })[0]?.name).toBe('cast.googleCast');
    expect(rows({ devices: [unnamed] })[0]?.name).toBe('cast.googleCast');
  });

  it('keeps the row of an open session after the devices went out of reach', () => {
    expect(rows({ available: false, connected: SALON })).toHaveLength(1);
  });

  it('lists one row per device a phone heard', () => {
    expect(rows({ devices: [SALON, KITCHEN] }).map((r) => [r.id, r.name])).toEqual([
      ['googlecast.chromecast-1', 'Salon'],
      ['googlecast.b8_27_eb_42', 'Kitchen'],
    ]);
  });

  it('adds the connected device when the phone no longer lists it', () => {
    expect(rows({ devices: [KITCHEN], connected: SALON }).map((r) => r.name)).toEqual([
      'Kitchen',
      'Salon',
    ]);
  });

  it('puts the title on the row of the session device, with its tracks', () => {
    const [kitchen, salon] = rows(
      { devices: [KITCHEN, SALON], connected: SALON, media: mediaStatus() },
      SHOWN,
    );

    expect(kitchen?.nowPlaying).toBeUndefined();
    expect(salon?.nowPlaying).toMatchObject({
      item: { id: 'it1' },
      positionMs: 42_000,
      durationMs: 100_000,
      state: 'playing',
      audioIndex: 1,
      subtitleIndex: 0,
      subtitles: [{ index: 0, label: 'lang.en' }],
    });
  });

  it('starts a title from the top until the TV says where it is', () => {
    const [row] = googleCastRows({
      snapshot: snapshot({ connected: SALON }),
      shown: SHOWN,
      playhead: null,
      loading: false,
      t: keyOnly,
    });

    expect(row?.nowPlaying?.positionMs).toBe(0);
  });

  it('reads as buffering while the TV is idle with a title it was just sent', () => {
    const [row] = rows({ connected: SALON, media: mediaStatus({ state: 'idle' }) }, SHOWN);

    expect(row?.nowPlaying?.state).toBe('buffering');
  });

  it('reads as buffering while the TV has said nothing yet', () => {
    const [row] = rows({ connected: SALON }, SHOWN);

    expect(row?.nowPlaying?.state).toBe('buffering');
  });
});

describe('row ids', () => {
  it('keeps a long device id within what a receiver id may be', () => {
    const id = googleCastRowId({ id: 'x'.repeat(80), name: 'TV', model: null });

    expect(id).toHaveLength(64);
    expect(isGoogleCastRowId(id)).toBe(true);
  });

  it('tells a Google Cast row from a KROMA television', () => {
    expect(isGoogleCastReceiver({ platform: 'googlecast' })).toBe(true);
    expect(isGoogleCastReceiver({ platform: 'Tizen' })).toBe(false);
    expect(isGoogleCastRowId('tv-salon-01')).toBe(false);
  });

  it('finds the device behind a phone row, and none behind the chooser row', () => {
    const heard = snapshot({ devices: [SALON] });

    expect(deviceOfRow(heard, 'googlecast.chromecast-1')).toBe(SALON);
    expect(deviceOfRow(snapshot(), 'googlecast.browser')).toBeUndefined();
  });

  it('names no row for a snapshot with no session', () => {
    expect(connectedRowId(snapshot())).toBeNull();
    expect(connectedRowId(snapshot({ connected: SALON }))).toBe('googlecast.browser');
  });
});
