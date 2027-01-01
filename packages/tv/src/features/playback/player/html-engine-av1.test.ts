// @vitest-environment jsdom

import type { MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { type FakeVideo, fakeVideo } from '@kromatv/core/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeListeners, movie } from '#tv/shared/playback/engine.fixture';
import { HtmlEngine } from './html-engine';

const coded = (codec: string): MediaItem => {
  const item = movie('vid1');
  return {
    ...item,
    video: { codec, width: 3840, height: 2160, hdr: false, bitDepth: 10, hdrFormat: null },
  };
};

function open(fv: FakeVideo, item: MediaItem) {
  const listeners = fakeListeners();
  const hlsMasterUrl = vi.fn(
    (id: string, aac = false, startSec = 0) => `master:${id}:${aac}:${startSec}`,
  );
  const engine = new HtmlEngine({
    video: fv.el,
    client: fakeClient({
      media: { streamUrl: (id: string) => `stream:${id}`, hlsMasterUrl },
    }),
    item,
    direct: true,
    masterAac: true,
    masterShaka: false,
    forceNativeHls: true,
    initialRendition: 0,
    durationSec: 7200,
    startSec: 600,
    listeners,
  });
  return { engine, listeners, hlsMasterUrl };
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ headers: { get: () => null } })),
  );
});

describe('an AV1 file the set turns down', () => {
  it('plays on from the server, at the place the viewer was starting from', async () => {
    const fv = fakeVideo();
    const { engine, listeners } = open(fv, coded('av1'));

    fv.fire('error');

    await vi.waitFor(() => expect(fv.get('src')).toBe('master:vid1:true:600'));
    expect(listeners.onWaiting).toHaveBeenCalledOnce();
    expect(listeners.onError).not.toHaveBeenCalled();
    expect(engine.position()).toBe(600);
  });

  it('keeps the place it had reached when the picture stops halfway', async () => {
    const fv = fakeVideo();
    open(fv, coded('av1'));
    fv.set('currentTime', 1234);

    fv.fire('error');

    await vi.waitFor(() => expect(fv.get('src')).toBe('master:vid1:true:1234'));
  });

  it('does not ask the server for AV1 again', () => {
    const fv = fakeVideo();
    const { hlsMasterUrl } = open(fv, coded('av1'));

    fv.fire('error');

    expect(hlsMasterUrl).toHaveBeenCalledWith('vid1', true, 600, 0, {
      copyCodecs: expect.any(Array),
      videoCodecs: expect.not.arrayContaining(['av1']),
      sixSpeakers: false,
    });
  });

  it('leaves the resume seek of the file behind', async () => {
    const fv = fakeVideo();
    open(fv, coded('av1'));
    fv.fire('error');
    await vi.waitFor(() => expect(fv.get('src')).toBe('master:vid1:true:600'));

    fv.fire('loadedmetadata');

    expect(fv.get('currentTime')).toBe(0);
  });

  it('says so when the server cannot play it either', async () => {
    const fv = fakeVideo();
    const { listeners } = open(fv, coded('av1'));
    fv.fire('error');
    await vi.waitFor(() => expect(fv.get('src')).toBe('master:vid1:true:600'));

    fv.fire('error');

    expect(listeners.onError).toHaveBeenCalledOnce();
  });

  it('leaves a file nobody probed to fail as before', () => {
    const fv = fakeVideo();
    const { listeners, hlsMasterUrl } = open(fv, { ...movie('vid1'), video: null });

    fv.fire('error');

    expect(listeners.onError).toHaveBeenCalledOnce();
    expect(hlsMasterUrl).not.toHaveBeenCalled();
  });

  it('is the only file with that way out', () => {
    const fv = fakeVideo();
    const { listeners, hlsMasterUrl } = open(fv, coded('hevc'));

    fv.fire('error');

    expect(listeners.onError).toHaveBeenCalledOnce();
    expect(hlsMasterUrl).not.toHaveBeenCalled();
  });
});
