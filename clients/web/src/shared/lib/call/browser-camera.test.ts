import { afterEach, describe, expect, it, vi } from 'vitest';
import { callBrowser, FakeStream, FakeTrack } from '#web/shared/lib/call/browser-call.fixture';
import { BrowserCamera, BrowserPicture, openCamera } from '#web/shared/lib/call/browser-camera';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('openCamera', () => {
  it('asks for the camera facing the person, in a square a face tile needs', async () => {
    const asked = callBrowser();

    await openCamera(vi.fn());

    expect(asked).toHaveBeenCalledWith({
      video: {
        facingMode: 'user',
        width: { ideal: 480 },
        height: { ideal: 480 },
        frameRate: { ideal: 30, max: 30 },
      },
    });
  });

  it('gives the face, for the person to see and for a connection to send', async () => {
    const recorded = new FakeStream([new FakeTrack('video')]);
    callBrowser(vi.fn(() => Promise.resolve(recorded)));

    const camera = await openCamera(vi.fn());

    expect(camera).toBeInstanceOf(BrowserCamera);
    expect(camera).toMatchObject({ track: recorded.tracks[0], picture: { id: 'a stream' } });
    expect(camera).toHaveProperty('picture', expect.any(BrowserPicture));
  });

  it('turns the camera off when it stops', async () => {
    const track = new FakeTrack('video');
    callBrowser(vi.fn(() => Promise.resolve(new FakeStream([track]))));
    const camera = await openCamera(vi.fn());

    if (typeof camera !== 'string') {
      camera.stop();
    }

    expect(track.stopped).toBe(true);
  });

  it('says why the camera did not turn on', async () => {
    callBrowser(vi.fn(() => Promise.resolve(new FakeStream([]))));

    expect(await openCamera(vi.fn())).toBe('missing');
  });
});
