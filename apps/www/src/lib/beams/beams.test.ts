// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shineBeams } from './beams.ts';
import { fakeGl } from './shader.fixture.ts';
import { ARRIVED } from './voyage.ts';

let see: (isIntersecting: boolean) => void;
let reshape: () => void;
const forget = vi.fn();
const frames = new Map<number, FrameRequestCallback>();

function box(at: { x: number; y: number; width: number; height: number }) {
  const part = document.createElement('div');
  part.getBoundingClientRect = () => DOMRect.fromRect(at);
  return part;
}

function stage(context: unknown) {
  const canvas = Object.assign(document.createElement('canvas'), { getContext: () => context });
  canvas.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 100, width: 1000, height: 600 });
  return {
    canvas,
    lamp: box({ x: 800, y: 400, width: 0, height: 0 }),
    words: box({ x: 100, y: 200, width: 400, height: 200 }),
  };
}

function nextFrame(now: number) {
  const due = [...frames.values()];
  frames.clear();
  for (const frame of due) {
    frame(now);
  }
}

function prefersStill(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches }));
}

beforeEach(() => {
  frames.clear();
  forget.mockClear();
  prefersStill(false);
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('performance', { now: () => 0 });
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
    frames.set(frames.size + 1, frame);
    return frames.size;
  });
  vi.stubGlobal('cancelAnimationFrame', () => frames.clear());
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn();
      disconnect = forget;
      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        see = (isIntersecting) => tell([{ isIntersecting }]);
      }
    },
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      disconnect = forget;
      constructor(tell: () => void) {
        reshape = tell;
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('shineBeams', () => {
  it('gives up where the browser has no WebGL 2', () => {
    expect(shineBeams(stage(null))).toBeNull();
  });

  it('gives up when the shader does not compile or link', () => {
    expect(shineBeams(stage(fakeGl({ getShaderParameter: () => false }).context))).toBeNull();
    expect(shineBeams(stage(fakeGl({ getProgramParameter: () => false }).context))).toBeNull();
    expect(shineBeams(stage(fakeGl({ createShader: () => null }).context))).toBeNull();
    expect(shineBeams(stage(fakeGl({ createProgram: () => null }).context))).toBeNull();
  });

  it('puts the lamp and the words where they are on the page', () => {
    const { context, uniforms } = fakeGl();
    shineBeams(stage(context));

    reshape();

    expect(uniforms.uSize).toEqual([1000, 600]);
    expect(uniforms.uLamp).toEqual([800, 300]);
    expect(uniforms.uWords).toEqual([300, 200, 200, 100]);
    expect(uniforms.uUnit).toEqual([430]);
    expect(uniforms.uWheel?.length).toBe(18);
  });

  it('moves only while it is wanted and in sight', () => {
    const { context, uniforms } = fakeGl();
    const beams = shineBeams(stage(context));

    beams?.play();
    expect(frames.size).toBe(0);
    see(true);
    nextFrame(16);
    expect(uniforms.uTravel?.[0]).toBeGreaterThan(0);
    see(false);
    expect(frames.size).toBe(0);
    see(true);
    beams?.pause();

    expect(frames.size).toBe(0);
  });

  it('does not jump after a long pause between two frames', () => {
    const { context, uniforms } = fakeGl();
    shineBeams(stage(context))?.play();

    see(true);
    nextFrame(60_000);

    expect(uniforms.uTravel?.[0]).toBeLessThan(2);
  });

  it('draws a smaller picture on a device that cannot keep up', () => {
    const { context, uniforms } = fakeGl();
    shineBeams(stage(context))?.play();
    reshape();

    see(true);
    for (let frame = 1; frame <= 24; frame += 1) {
      nextFrame(frame * 50);
    }

    expect(uniforms.uResolution).toEqual([750, 450]);
    expect(uniforms.uSize).toEqual([1000, 600]);
  });

  it('shows the beams already out to a reader who asked for less motion', () => {
    prefersStill(true);
    const { context, uniforms } = fakeGl();
    shineBeams(stage(context));

    reshape();

    expect(uniforms.uTravel).toEqual([ARRIVED.travel]);
    expect(uniforms.uReach).toEqual([ARRIVED.reach]);
    expect(frames.size).toBe(0);
  });

  it('leaves nothing running once stopped', () => {
    const beams = shineBeams(stage(fakeGl().context));
    beams?.play();
    see(true);

    beams?.stop();

    expect(frames.size).toBe(0);
    expect(forget).toHaveBeenCalledTimes(2);
  });
});
