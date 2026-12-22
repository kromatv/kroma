import { afterEach, describe, expect, it, vi } from 'vitest';
import { callBrowser, FakeStream, FakeTrack } from '#web/shared/lib/call/browser-call.fixture';
import { deviceAllowed, openDevice } from '#web/shared/lib/call/browser-devices';

function named(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

const open = (lost = vi.fn()) => openDevice({ audio: true }, { from: (opened) => opened, lost });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('deviceAllowed', () => {
  it.each([
    ['granted', true],
    ['prompt', false],
    ['denied', false],
  ])('for a camera that is %s says %s', async (state, allowed) => {
    const query = vi.fn(() => Promise.resolve({ state }));
    vi.stubGlobal('navigator', { permissions: { query } });

    expect(await deviceAllowed('camera')).toBe(allowed);
    expect(query).toHaveBeenCalledWith({ name: 'camera' });
  });

  it('rejects in a browser that cannot say', async () => {
    vi.stubGlobal('navigator', {});

    await expect(deviceAllowed('microphone')).rejects.toThrow(TypeError);
  });
});

describe('openDevice', () => {
  it('gives what the browser records and its track', async () => {
    const recorded = new FakeStream();
    const asked = callBrowser(vi.fn(() => Promise.resolve(recorded)));

    const opened = await open();

    expect(opened).toEqual({ stream: recorded, track: recorded.tracks[0] });
    expect(asked).toHaveBeenCalledWith({ audio: true });
  });

  it('says when the browser takes the device back', async () => {
    const track = new FakeTrack();
    callBrowser(vi.fn(() => Promise.resolve(new FakeStream([track]))));
    const lost = vi.fn();
    await open(lost);

    track.end();

    expect(lost).toHaveBeenCalledOnce();
  });

  it('opens nothing on an address that is not secure', async () => {
    const asked = callBrowser();
    vi.stubGlobal('isSecureContext', false);

    expect(await open()).toBe('insecure');
    expect(asked).not.toHaveBeenCalled();
  });

  it('opens nothing in a browser that offers no device there', async () => {
    callBrowser();
    vi.stubGlobal('navigator', {});

    expect(await open()).toBe('insecure');
  });

  it.each([
    ['the person or the browser refused it', named('NotAllowedError'), 'refused'],
    ['the computer has none', named('NotFoundError'), 'missing'],
    ['none fits what was asked', named('OverconstrainedError'), 'missing'],
    ['another app holds it', named('NotReadableError'), 'busy'],
    ['anything else went wrong', new Error('gone'), 'refused'],
  ])('says why when %s', async (_why, error, refusal) => {
    callBrowser(vi.fn(() => Promise.reject(error)));

    expect(await open()).toBe(refusal);
  });

  it('says there is none when the recording holds no track', async () => {
    callBrowser(vi.fn(() => Promise.resolve(new FakeStream([]))));

    expect(await open()).toBe('missing');
  });
});
