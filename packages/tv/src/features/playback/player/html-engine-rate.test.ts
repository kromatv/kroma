// @vitest-environment jsdom

import { fakeClient } from '@kromatv/client/test';
import { type FakeVideo, fakeVideo } from '@kromatv/core/test';
import { describe, expect, it, vi } from 'vitest';
import { fakeListeners, movie } from '#tv/shared/playback/engine.fixture';
import { HtmlEngine } from './html-engine';

const DESKTOP = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
const LG = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/94.0 Safari/537.36';

function direct(fv: FakeVideo): HtmlEngine {
  return new HtmlEngine({
    video: fv.el,
    client: fakeClient({ media: { streamUrl: (id: string) => `stream:${id}` } }),
    item: movie('vid1'),
    direct: true,
    masterAac: false,
    masterShaka: false,
    forceNativeHls: true,
    initialRendition: 0,
    durationSec: 120,
    startSec: 0,
    listeners: fakeListeners(),
  });
}

describe('HtmlEngine rate', () => {
  it('can change its rate in a browser', () => {
    vi.stubGlobal('navigator', { userAgent: DESKTOP });
    const engine = direct(fakeVideo());

    expect(engine.canChangeRate()).toBe(true);
  });

  it('cannot change its rate on a television', () => {
    vi.stubGlobal('navigator', { userAgent: LG });
    const engine = direct(fakeVideo());

    expect(engine.canChangeRate()).toBe(false);
  });

  it('plays the element at the rate, and keeps it there across a reload', () => {
    vi.stubGlobal('navigator', { userAgent: DESKTOP });
    const fv = fakeVideo({ defaultPlaybackRate: 1 });
    const engine = direct(fv);

    engine.setRate(1.05);

    expect(fv.get('playbackRate')).toBe(1.05);
    expect(fv.get('defaultPlaybackRate')).toBe(1.05);
  });

  it('leaves the element at its normal rate on a television', () => {
    vi.stubGlobal('navigator', { userAgent: LG });
    const fv = fakeVideo({ defaultPlaybackRate: 1 });
    const engine = direct(fv);

    engine.setRate(1.05);

    expect(fv.get('playbackRate')).toBe(1);
    expect(fv.get('defaultPlaybackRate')).toBe(1);
  });

  it('plays the element as loud as it is told, and hands it back at its full volume', () => {
    const fv = fakeVideo({ volume: 1 });
    const engine = direct(fv);

    engine.setGain(0.4);
    const lowered = fv.get('volume');
    engine.destroy();

    expect(lowered).toBe(0.4);
    expect(fv.get('volume')).toBe(1);
  });

  it('hands the element back at its normal rate', () => {
    vi.stubGlobal('navigator', { userAgent: DESKTOP });
    const fv = fakeVideo({ defaultPlaybackRate: 1 });
    const engine = direct(fv);
    engine.setRate(1.05);

    engine.destroy();

    expect(fv.get('defaultPlaybackRate')).toBe(1);
  });
});
