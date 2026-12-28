import { describe, expect, it } from 'vitest';
import { CAST_NOTE, sdkDevice, sdkStatus } from './fake-sdk.fixture';
import { parseDevice, parseDevices, parseMediaStatus } from './media-status';

describe('parseDevices', () => {
  it('lists each screen by its id, its name and its model', () => {
    expect(parseDevices([sdkDevice('abc123', 'Living room')])).toEqual([
      { id: 'abc123', name: 'Living room', model: 'Chromecast' },
    ]);
  });

  it('leaves out a device that cannot show video', () => {
    const report = [sdkDevice('tv', 'Living room'), sdkDevice('speaker', 'Kitchen', ['AudioOut'])];

    expect(parseDevices(report).map((device) => device.id)).toEqual(['tv']);
  });

  it('leaves out a device that does not say what it can do', () => {
    expect(parseDevices([{ deviceId: 'old', friendlyName: 'Attic' }])).toEqual([]);
  });

  it('drops an entry without an id and keeps the rest', () => {
    expect(parseDevices([{ friendlyName: 'Ghost' }, sdkDevice('tv', 'Den')])).toHaveLength(1);
  });

  it('reads a report that is not a list as no device', () => {
    expect(parseDevices({ devices: [] })).toEqual([]);
  });
});

describe('parseDevice', () => {
  it('names a device with no friendly name after its model', () => {
    expect(parseDevice({ deviceId: 'abc', friendlyName: '', modelName: 'Google TV' })).toEqual({
      id: 'abc',
      name: 'Google TV',
      model: 'Google TV',
    });
  });

  it('names a device that gives neither a name nor a model by its id', () => {
    expect(parseDevice({ deviceId: 'abc' })).toEqual({ id: 'abc', name: 'abc', model: null });
  });

  it('reads no device from a null session', () => {
    expect(parseDevice(null)).toBeNull();
  });
});

describe('parseMediaStatus', () => {
  it('maps a playing title with the item it was loaded for', () => {
    const status = sdkStatus('playing', 612.5, { activeTrackIds: [3] });

    expect(parseMediaStatus(status)).toEqual({
      itemId: 'item-1',
      note: null,
      state: 'playing',
      idleReason: null,
      positionSec: 612.5,
      durationSec: 5400,
      tracks: [],
      activeTrackIds: [3],
    });
  });

  it('lists the tracks the TV holds as it numbers them', () => {
    const mediaInfo = {
      mediaTracks: [
        { id: 1, type: 'audio', name: 'English', language: 'en' },
        { id: 3, type: 'text', name: 'Français', language: 'fr', subtype: 'subtitles' },
        { id: 'bad', type: 'text' },
      ],
    };

    expect(parseMediaStatus(sdkStatus('paused', 0, { mediaInfo }))?.tracks).toEqual([
      { id: 1, kind: 'audio', name: 'English', language: 'en' },
      { id: 3, kind: 'text', name: 'Français', language: 'fr' },
    ]);
  });

  it('reports a title still loading as buffering', () => {
    expect(parseMediaStatus(sdkStatus('loading', 0))?.state).toBe('buffering');
  });

  it('keeps why the player went idle', () => {
    const status = parseMediaStatus(sdkStatus('idle', 0, { idleReason: 'error' }));

    expect(status).toMatchObject({ state: 'idle', idleReason: 'error' });
  });

  it('drops an idle reason the player is no longer idle for', () => {
    const status = parseMediaStatus(sdkStatus('playing', 4, { idleReason: 'finished' }));

    expect(status?.idleReason).toBeNull();
  });

  it('reads a state the SDK could not name as idle', () => {
    expect(parseMediaStatus(sdkStatus('unknown', 0))?.state).toBe('idle');
  });

  it('has no item for media another sender loaded', () => {
    const status = sdkStatus('playing', 1, { mediaInfo: { customData: { contentId: 'x' } } });

    expect(parseMediaStatus(status)?.itemId).toBeNull();
  });

  it('reads the note its load left', () => {
    const status = sdkStatus('playing', 1, { mediaInfo: { customData: CAST_NOTE } });

    expect(parseMediaStatus(status)).toMatchObject({ itemId: 'item-1', note: CAST_NOTE });
  });

  it('has no duration for a stream whose length the TV does not know', () => {
    const mediaInfo = { streamDuration: -1, customData: { itemId: 'item-1' } };

    const status = parseMediaStatus(sdkStatus('playing', 1, { mediaInfo }));

    expect(status).toMatchObject({ itemId: 'item-1', durationSec: null });
  });

  it('reads a status without media information as an empty title', () => {
    const status = parseMediaStatus({ playerState: 'idle', streamPosition: 0, mediaInfo: null });

    expect(status).toMatchObject({
      itemId: null,
      durationSec: null,
      tracks: [],
      activeTrackIds: [],
    });
  });

  it('is about the title the TV named before when it names none', () => {
    const mediaInfo = {
      streamDuration: 60,
      customData: { itemId: 'item-1' },
      mediaTracks: [{ id: 1, type: 'video' }],
    };
    const loaded = parseMediaStatus(sdkStatus('playing', 1, { mediaInfo }));
    const failed = { playerState: 'idle', idleReason: 'error', streamPosition: 0 };

    expect(parseMediaStatus(failed, loaded)).toMatchObject({
      itemId: 'item-1',
      state: 'idle',
      idleReason: 'error',
      durationSec: 60,
      tracks: [{ id: 1, kind: 'video' }],
    });
  });

  it('reads no status when the TV holds no media', () => {
    expect(parseMediaStatus(null)).toBeNull();
  });
});
