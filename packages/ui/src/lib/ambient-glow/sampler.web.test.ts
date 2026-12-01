// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { createFrameSampler } from './sampler.web';

const PIXELS = new Uint8ClampedArray(64 * 72 * 4);
const SWIFTSHADER =
  'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)';

type Methods = Record<string, unknown>;

function fakeContext(methods: Methods, stubRest: (key: string) => unknown) {
  const base = { canvas: document.createElement('canvas'), transferFromImageBitmap: vi.fn() };
  return new Proxy(base, {
    get: (target, key) => methods[String(key)] ?? Reflect.get(target, key) ?? stubRest(String(key)),
  });
}

function contexts(
  byType: Record<string, Methods>,
  stubRest: (key: string) => unknown = () => undefined,
) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((type: string) => {
    const methods = byType[type];
    return methods ? fakeContext(methods, stubRest) : null;
  });
}

function framedVideo() {
  const video = document.createElement('video');
  Object.defineProperty(video, 'readyState', { value: video.HAVE_CURRENT_DATA });
  return video;
}

function canvas2d() {
  const drawImage = vi.fn();
  return { drawImage, methods: { drawImage, getImageData: () => ({ data: PIXELS }) } };
}

describe('createFrameSampler', () => {
  it('reads through WebGL where a GPU draws it', () => {
    const calls: string[] = [];
    contexts({ webgl: {}, '2d': canvas2d().methods }, (key) => () => {
      calls.push(key);
      return {};
    });
    const video = framedVideo();

    const frame = createFrameSampler()?.read(video);

    expect(calls).toContain('texImage2D');
    expect(calls).toContain('readPixels');
    expect(frame).toMatchObject({ width: 64, height: 72 });
  });

  it('scales frames on a 2D canvas where WebGL draws in software', () => {
    const loseContext = vi.fn();
    const { drawImage, methods } = canvas2d();
    contexts({
      webgl: {
        getExtension: (name: string) =>
          name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 1 } : { loseContext },
        getParameter: () => SWIFTSHADER,
      },
      '2d': methods,
    });
    const video = framedVideo();

    const frame = createFrameSampler()?.read(video);

    expect(loseContext).toHaveBeenCalled();
    expect(drawImage).toHaveBeenCalledWith(video, 0, 0, 64, 72);
    expect(frame).toEqual({ width: 64, height: 72, data: PIXELS });
  });

  it('waits for the video to have a frame', () => {
    const { drawImage, methods } = canvas2d();
    contexts({ '2d': methods });

    const frame = createFrameSampler()?.read(document.createElement('video'));

    expect(frame).toBeNull();
    expect(drawImage).not.toHaveBeenCalled();
  });

  it('falls back to the 2D canvas when the shaders will not build', () => {
    const { methods } = canvas2d();
    contexts({ webgl: { createShader: () => null }, '2d': methods }, () => () => ({}));

    expect(createFrameSampler()?.read(framedVideo())).toEqual({
      width: 64,
      height: 72,
      data: PIXELS,
    });
  });

  it('has nothing to read with where the browser has no canvas', () => {
    contexts({});

    expect(createFrameSampler()).toBeNull();
  });
});
