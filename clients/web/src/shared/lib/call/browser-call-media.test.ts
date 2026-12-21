import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserCallMedia } from '#web/shared/lib/call/browser-call-media';
import { callBrowser, FakePeer, only } from '#web/shared/lib/call/browser-call.fixture';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('browserCallMedia', () => {
  it('gives a browser with no peer connections no call', () => {
    vi.stubGlobal('RTCPeerConnection', undefined);

    expect(browserCallMedia()).toBeUndefined();
  });

  it('opens the browser microphone', async () => {
    const asked = callBrowser();

    await browserCallMedia()?.microphone();

    expect(asked).toHaveBeenCalledOnce();
  });

  it('connects through the servers it was given', () => {
    callBrowser();

    browserCallMedia()?.connect([{ urls: ['stun:stun.cloudflare.com:443'] }]);

    expect(only(FakePeer.made, 'peer connection').config).toEqual({
      iceServers: [{ urls: ['stun:stun.cloudflare.com:443'] }],
    });
  });
});
