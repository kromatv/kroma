import { fakeClient } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { movie } from '#tv/shared/playback/engine.fixture';
import { listenersInto, read } from './engine-journal.fixture';
import { VlcEngine } from './vlc-engine';

const client = fakeClient({ media: { streamUrl: () => 'file' } });

function opened(from = client) {
  const journal: string[] = [];
  const engine = new VlcEngine({
    client: from,
    item: movie('m1'),
    durationSec: 360,
    initialRendition: 0,
    startSec: 30,
    direct: true,
    listeners: listenersInto(journal),
  });
  return { engine, journal };
}

describe('VlcEngine reports', () => {
  it('asks for its surface, spins while the cache fills, then plays', () => {
    const { engine, journal } = opened();

    engine.reportState('opening');
    engine.reportState('buffering', 40);
    engine.reportState('buffering', 100);
    engine.reportState('playing');

    expect(read(journal)).toEqual([
      'onSurfaceChange',
      'onBuffered null',
      'onWaiting',
      'onBuffered null',
      'onReady',
      'onPlaying',
      'onPlaying',
      'onReady',
    ]);
  });

  it('takes a buffering report without a figure for a full cache', () => {
    const { engine, journal } = opened();
    read(journal);

    engine.reportState('buffering');

    expect(read(journal)).toEqual(['onBuffered null', 'onReady', 'onPlaying']);
  });

  it('does not say a paused film plays when its cache is full', () => {
    const { engine, journal } = opened();
    engine.pause();
    read(journal);

    engine.reportState('buffering', 100);

    expect(read(journal)).toEqual(['onBuffered null', 'onReady']);
  });

  it('reports the time, what is buffered, then a new length', () => {
    const { engine, journal } = opened();
    read(journal);

    engine.reportTime(12_000, 400_000);
    engine.reportTime(13_000, 0);

    expect(read(journal)).toEqual([
      'onTime 12',
      'onBuffered null',
      'onDuration 400',
      'onTime 13',
      'onBuffered null',
    ]);
  });

  it('reports a pause, a seek and the end once each', () => {
    const { engine, journal } = opened();
    read(journal);

    engine.pause();
    engine.reportState('paused');
    engine.seekTo(200);
    engine.play();
    engine.reportState('ended');

    expect(read(journal)).toEqual(['onPause', 'onPause', 'onTime 200', 'onPlay', 'onEnded']);
    expect(engine.viewState).toMatchObject({ seekMs: 200_000, seekNonce: 1, paused: false });
  });

  it('seeks for a restart, because there is no other source to open', () => {
    const { engine, journal } = opened();
    read(journal);

    engine.restart(200);

    expect(read(journal)).toEqual(['onTime 200']);
    expect(engine.viewState.seekMs).toBe(200_000);
  });

  it('opens the address in use for a restart once the server is reached at another one', () => {
    let address = 'https://81.2.69.160/file';
    const moving = fakeClient({ media: { streamUrl: () => address } });
    const { engine, journal } = opened(moving);
    read(journal);

    address = 'https://home.kroma.example/file';
    engine.restart(200.4);

    expect(read(journal)).toEqual(['onSurfaceChange']);
    expect(engine.source).toEqual({ uri: 'https://home.kroma.example/file', startMs: 200_400 });
  });

  it('opens the address in use where nobody draws its surface', () => {
    let address = 'https://81.2.69.160/file';
    const moving = fakeClient({ media: { streamUrl: () => address } });
    const engine = new VlcEngine({
      client: moving,
      item: movie('m1'),
      durationSec: 360,
      initialRendition: 0,
      startSec: 30,
      direct: true,
      listeners: { ...listenersInto([]), onSurfaceChange: undefined },
    });

    address = 'https://home.kroma.example/file';
    engine.restart(0);

    expect(engine.source).toEqual({ uri: 'https://home.kroma.example/file', startMs: 0 });
  });

  it('says it failed at once, and nothing at all once it is closed', () => {
    const { engine, journal } = opened();
    read(journal);

    engine.reportError();
    engine.destroy();
    engine.reportError();
    engine.reportState('playing');
    engine.reportTime(1000, 1000);
    engine.reportStats({ lostPictures: 3, displayedPictures: 97, inputBitrate: 1 });

    expect(read(journal)).toEqual(['onError']);
    expect(engine.debugRows()).toEqual([
      { label: 'Plane', value: 'libVLC' },
      { label: 'VLC state', value: 'idle' },
      { label: 'VLC buffer', value: '0%' },
    ]);
  });

  it('leaves out of the debug panel what libVLC counted nothing of', () => {
    const { engine } = opened();

    engine.reportStats({ lostPictures: 0, displayedPictures: 0, inputBitrate: 0 });
    const counted = engine.debugRows().map((row) => row.label);
    engine.reportStats({ lostPictures: 0, displayedPictures: 1, inputBitrate: 0.5 });

    expect(counted).toEqual(['Plane', 'VLC state', 'VLC buffer']);
    expect(engine.debugRows().slice(3)).toEqual([
      { label: 'Dropped frames', value: '0 / 1' },
      { label: 'Bitrate', value: '4.0 Mb/s' },
    ]);
  });
});
