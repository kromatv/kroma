// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceByHand } from '#site/lib/device.fixture';
import { shineBeams } from './beams.ts';
import { fakeGl } from './shader.fixture.ts';
import { ARRIVED, voyageAt } from './voyage.ts';

let see: (...isIntersecting: boolean[]) => void;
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
  canvas.getBoundingClientRect = () =>
    DOMRect.fromRect({ x: 50, y: 100, width: 1000, height: 600 });
  return {
    canvas,
    lamp: box({ x: 840, y: 380, width: 20, height: 40 }),
    words: box({ x: 150, y: 200, width: 400, height: 200 }),
  };
}

function nextFrame(now: number) {
  const due = [...frames.values()];
  frames.clear();
  for (const frame of due) {
    frame(now);
  }
}

beforeEach(() => {
  frames.clear();
  forget.mockClear();
  deviceByHand();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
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
        see = (...seen) => tell(seen.map((isIntersecting) => ({ isIntersecting })));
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
  });

  it.each([
    ['a program', { createProgram: () => null }],
    ['the corners', { createShader: (kind: string) => (kind === 'vertex' ? null : {}) }],
    ['the picture', { createShader: (kind: string) => (kind === 'fragment' ? null : {}) }],
  ])('gives up before it links when the browser refuses %s', (_part, answers) => {
    const { context, calls } = fakeGl(answers);

    expect(shineBeams(stage(context))).toBeNull();
    expect(calls.map(([name]) => name)).not.toContain('linkProgram');
  });

  it('paints one triangle that covers the whole picture', () => {
    const { context, calls } = fakeGl();
    shineBeams(stage(context));

    reshape();

    expect(calls).toContainEqual(['bindAttribLocation', {}, 0, 'corner']);
    expect(calls).toContainEqual([
      'bufferData',
      'corners',
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      'once',
    ]);
    expect(calls).toContainEqual(['enableVertexAttribArray', 0]);
    expect(calls).toContainEqual(['vertexAttribPointer', 0, 2, 'float', false, 0, 0]);
    expect(calls).toContainEqual(['viewport', 0, 0, 1000, 600]);
    expect(calls.at(-1)).toEqual(['drawArrays', 'triangles', 0, 3]);
  });

  it('keeps a picture of one pixel while the page gives it no room', () => {
    const { context, uniforms } = fakeGl();
    const folded = stage(context);
    folded.canvas.getBoundingClientRect = () => DOMRect.fromRect({ width: 0, height: 0 });
    shineBeams(folded);

    reshape();

    expect(uniforms.uResolution).toEqual([1, 1]);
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
    see(true);

    expect(frames.size).toBe(0);
  });

  it('gives its pixels back while nobody sees it, and draws again before it is seen', () => {
    const { context, uniforms } = fakeGl();
    const seen = stage(context);
    shineBeams(seen);

    see(false);
    reshape();
    expect([seen.canvas.width, seen.canvas.height]).toEqual([1, 1]);
    see(true);

    expect([seen.canvas.width, seen.canvas.height]).toEqual([1000, 600]);
    expect(uniforms.uResolution).toEqual([1000, 600]);
  });

  it('shows the beams already out on a device with no graphics card', () => {
    deviceByHand({ hasCard: false });
    const { context, uniforms } = fakeGl();
    shineBeams(stage(context));

    reshape();

    expect(uniforms.uTravel).toEqual([ARRIVED.travel]);
  });

  it('waits to be asked, even in sight', () => {
    shineBeams(stage(fakeGl().context));

    see(true);

    expect(frames.size).toBe(0);
  });

  it('goes by the last thing it heard about being in sight', () => {
    shineBeams(stage(fakeGl().context))?.play();

    see(true, false);
    expect(frames.size).toBe(0);
    see(false, true);
    expect(frames.size).toBe(1);
    see();

    expect(frames.size).toBe(0);
  });

  it('starts from the source and follows the clock', () => {
    const { context, uniforms } = fakeGl();
    shineBeams(stage(context))?.play();

    reshape();
    expect(uniforms.uTravel).toEqual([0]);
    see(true);
    nextFrame(16);
    nextFrame(48);

    expect(uniforms.uTravel?.[0]).toBeCloseTo(voyageAt(0.048).travel, 10);
    expect(uniforms.uStretch?.[0]).toBeCloseTo(voyageAt(0.048).stretch, 10);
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
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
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
