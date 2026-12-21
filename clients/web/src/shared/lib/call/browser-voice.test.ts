import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  callBrowser,
  FakeContext,
  FakeStream,
  FakeTrack,
  only,
} from '#web/shared/lib/call/browser-call.fixture';
import { BrowserVoice, openMicrophone } from '#web/shared/lib/call/browser-voice';

function named(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

async function opened(): Promise<BrowserVoice> {
  const voice = await openMicrophone();
  if (!(voice instanceof BrowserVoice)) {
    throw new Error('the microphone did not open');
  }
  return voice;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('openMicrophone', () => {
  it('asks for the voice with the echo, the noise and the level taken care of', async () => {
    const asked = callBrowser();

    await openMicrophone();

    expect(asked).toHaveBeenCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  });

  it('gives the voice the browser recorded', async () => {
    callBrowser();

    const voice = await opened();

    expect(voice.track).toBeInstanceOf(FakeTrack);
    expect(only(FakeContext.made, 'sound context').sources).toEqual([voice.stream]);
  });

  it('opens nothing on an address that is not secure', async () => {
    const asked = callBrowser();
    vi.stubGlobal('isSecureContext', false);

    expect(await openMicrophone()).toBe('insecure');
    expect(asked).not.toHaveBeenCalled();
  });

  it('opens nothing in a browser that offers no microphone there', async () => {
    callBrowser();
    vi.stubGlobal('navigator', {});

    expect(await openMicrophone()).toBe('insecure');
  });

  it('says the person or the browser refused it', async () => {
    callBrowser(vi.fn(() => Promise.reject(named('NotAllowedError'))));

    expect(await openMicrophone()).toBe('refused');
  });

  it('says the device has no microphone', async () => {
    callBrowser(vi.fn(() => Promise.reject(named('NotFoundError'))));

    expect(await openMicrophone()).toBe('missing');
  });

  it('says the device has no microphone the voice fits', async () => {
    callBrowser(vi.fn(() => Promise.reject(named('OverconstrainedError'))));

    expect(await openMicrophone()).toBe('missing');
  });

  it('says the device has no microphone when the stream carries no sound', async () => {
    callBrowser(vi.fn(() => Promise.resolve(new FakeStream([]))));

    expect(await openMicrophone()).toBe('missing');
  });

  it('counts anything else thrown as a refusal', async () => {
    callBrowser(vi.fn(() => Promise.reject(new Error('gone'))));

    expect(await openMicrophone()).toBe('refused');
  });
});

describe('BrowserVoice', () => {
  it('is silent while nothing is said', async () => {
    callBrowser();

    const voice = await opened();

    expect(voice.level()).toBe(0);
  });

  it('measures how loud the voice is', async () => {
    callBrowser();
    const voice = await opened();

    only(FakeContext.made, 'sound context').samples = Array.from({ length: 512 }, () => 0.1);

    expect(voice.level()).toBeCloseTo(0.3, 5);
  });

  it('reads a loud voice as full', async () => {
    callBrowser();
    const voice = await opened();

    only(FakeContext.made, 'sound context').samples = Array.from({ length: 512 }, () => 0.9);

    expect(voice.level()).toBe(1);
  });

  it('closes the microphone and its sound context when it stops', async () => {
    const recorded = new FakeStream();
    callBrowser(vi.fn(() => Promise.resolve(recorded)));
    const voice = await opened();

    voice.stop();

    expect(recorded.tracks.map((track) => track.stopped)).toEqual([true]);
    expect(only(FakeContext.made, 'sound context').close).toHaveBeenCalledOnce();
  });
});
