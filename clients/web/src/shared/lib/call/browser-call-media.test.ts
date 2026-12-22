import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowserPeer, callBrowser, only } from '#web/shared/lib/call/browser-call.fixture';
import { browserCallMedia } from '#web/shared/lib/call/browser-call-media';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('browserCallMedia', () => {
  it('gives a browser with no peer connections no call', () => {
    vi.stubGlobal('RTCPeerConnection', undefined);

    expect(browserCallMedia()).toBeUndefined();
  });

  it('opens the microphone and the camera of the browser', async () => {
    const asked = callBrowser();
    const media = browserCallMedia();

    await media?.microphone(vi.fn());
    await media?.camera?.(vi.fn());

    expect(asked.mock.calls).toEqual([
      [{ audio: expect.any(Object) }],
      [{ video: expect.any(Object) }],
    ]);
  });

  it('connects through the servers it was given', () => {
    callBrowser();

    browserCallMedia()?.connect([{ urls: ['stun:stun.cloudflare.com:443'] }]);

    expect(only(BrowserPeer.made, 'peer connection').config).toMatchObject({
      iceServers: [{ urls: ['stun:stun.cloudflare.com:443'] }],
    });
  });
});
