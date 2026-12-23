// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toggleFullscreen } from '#web/features/playback/element/toggle-fullscreen';

const setDocument = (key: string, value: unknown) =>
  Object.defineProperty(document, key, { value, configurable: true, writable: true });

const requestFullscreen = vi.fn(async () => undefined);
const exitFullscreen = vi.fn(async () => undefined);
const webkitEnterFullscreen = vi.fn();

const frameOf = (extra: object = { requestFullscreen }) =>
  Object.assign(document.createElement('div'), extra);
const videoOf = (extra: object = { webkitEnterFullscreen }) =>
  Object.assign(document.createElement('video'), extra);

beforeEach(() => {
  vi.clearAllMocks();
  setDocument('exitFullscreen', exitFullscreen);
  setDocument('fullscreenEnabled', true);
  setDocument('fullscreenElement', null);
});
afterEach(() => {
  for (const key of ['exitFullscreen', 'fullscreenEnabled', 'fullscreenElement']) {
    Reflect.deleteProperty(document, key);
  }
});

describe('toggleFullscreen', () => {
  it('takes the whole frame in, so the chrome comes with the picture', () => {
    toggleFullscreen(frameOf(), videoOf());

    expect(requestFullscreen).toHaveBeenCalledOnce();
    expect(webkitEnterFullscreen).not.toHaveBeenCalled();
  });

  it('comes out when something is already fullscreen', () => {
    setDocument('fullscreenElement', document.body);

    toggleFullscreen(frameOf(), videoOf());

    expect(exitFullscreen).toHaveBeenCalledOnce();
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it('opens the player of the phone where the frame cannot go fullscreen', () => {
    toggleFullscreen(frameOf({ requestFullscreen: undefined }), videoOf());
    setDocument('fullscreenEnabled', false);
    toggleFullscreen(frameOf(), videoOf());

    expect(webkitEnterFullscreen).toHaveBeenCalledTimes(2);
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it('does nothing where neither can, or before the frame is there', () => {
    setDocument('fullscreenEnabled', false);

    expect(() => toggleFullscreen(frameOf(), videoOf({}))).not.toThrow();
    expect(() =>
      toggleFullscreen(frameOf(), videoOf({ webkitEnterFullscreen: true })),
    ).not.toThrow();
    expect(() => toggleFullscreen(frameOf(), null)).not.toThrow();
    toggleFullscreen(undefined, videoOf());

    expect(webkitEnterFullscreen).not.toHaveBeenCalled();
  });
});
