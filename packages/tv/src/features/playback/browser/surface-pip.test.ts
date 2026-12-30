// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PipBinding, PipHandle } from '#tv/features/playback/player/playback-backend';
import { browserPictureInPicture, useVideoPip } from './surface-pip';

function binding() {
  const pip = {
    attach: vi.fn<(view: PipHandle | null) => void>(),
    onStart: vi.fn(),
    onStop: vi.fn(),
  };
  const handle = () => pip.attach.mock.calls[0]?.[0] ?? null;
  return { pip: pip as PipBinding, calls: pip, handle };
}

function pipDocument(enabled: boolean) {
  const exit = vi.fn(async () => undefined);
  Object.defineProperty(document, 'pictureInPictureEnabled', {
    value: enabled,
    configurable: true,
  });
  Object.defineProperty(document, 'exitPictureInPicture', { value: exit, configurable: true });
  return exit;
}

function video({ paused = true } = {}) {
  const el = document.createElement('video');
  const request = vi.fn(async () => ({}) as PictureInPictureWindow);
  Object.defineProperty(el, 'requestPictureInPicture', { value: request });
  Object.defineProperty(el, 'paused', { value: paused });
  return { el, request };
}

afterEach(() => {
  Reflect.deleteProperty(document, 'pictureInPictureEnabled');
  Reflect.deleteProperty(document, 'exitPictureInPicture');
});

describe('browserPictureInPicture', () => {
  it('offers a video picture where the document enables picture-in-picture', () => {
    pipDocument(true);

    expect(browserPictureInPicture('video')).toBe(true);
  });

  it('withholds a video picture where the document disables picture-in-picture', () => {
    pipDocument(false);

    expect(browserPictureInPicture('video')).toBe(false);
  });

  it('never offers a plane the page does not draw', () => {
    pipDocument(true);

    expect(browserPictureInPicture('avplay')).toBe(false);
  });
});

describe('useVideoPip', () => {
  it('hands the video to the browser window', async () => {
    pipDocument(true);
    const v = video();
    const b = binding();

    renderHook(() => useVideoPip(b.pip, v.el));
    await b.handle()?.startPictureInPicture();

    expect(v.request).toHaveBeenCalledTimes(1);
  });

  it('leaves the browser window through the document', async () => {
    const exit = pipDocument(true);
    const b = binding();

    renderHook(() => useVideoPip(b.pip, video().el));
    await b.handle()?.stopPictureInPicture();

    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('reports the video entering the browser window', () => {
    pipDocument(true);
    const v = video();
    const b = binding();
    renderHook(() => useVideoPip(b.pip, v.el));

    v.el.dispatchEvent(new Event('enterpictureinpicture'));

    expect(b.calls.onStart).toHaveBeenCalledTimes(1);
  });

  it('reports the video leaving the browser window with whether it still plays', () => {
    pipDocument(true);
    const v = video({ paused: false });
    const b = binding();
    renderHook(() => useVideoPip(b.pip, v.el));

    v.el.dispatchEvent(new Event('leavepictureinpicture'));

    expect(b.calls.onStop).toHaveBeenCalledWith(true);
  });

  it('detaches and stops listening when unmounted', () => {
    pipDocument(true);
    const v = video();
    const b = binding();
    const { unmount } = renderHook(() => useVideoPip(b.pip, v.el));

    unmount();
    v.el.dispatchEvent(new Event('enterpictureinpicture'));

    expect(b.calls.onStart).not.toHaveBeenCalled();
    expect(b.calls.attach).toHaveBeenLastCalledWith(null);
  });

  it('stays inert without a video to hand over', () => {
    pipDocument(true);
    const b = binding();

    renderHook(() => useVideoPip(b.pip, null));

    expect(b.calls.attach).not.toHaveBeenCalled();
  });

  it('stays inert where the document disables picture-in-picture', () => {
    pipDocument(false);
    const b = binding();

    renderHook(() => useVideoPip(b.pip, video().el));

    expect(b.calls.attach).not.toHaveBeenCalled();
  });
});
