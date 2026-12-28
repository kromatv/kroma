// @vitest-environment jsdom
import { useFrame, useThree } from '@react-three/fiber';
import { act, createElement, type ReactNode } from 'react';
import { WebGLRenderTarget } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openRoot } from './gl-root';

const phone = vi.hoisted(() => ({
  takeSnapshotAsync: vi.fn(() => Promise.resolve({ localUri: 'file:///cache/corner.jpg' })),
  thrown: vi.fn((_uri: string): void => undefined),
}));

vi.mock('expo-gl', () => ({ GLView: { takeSnapshotAsync: phone.takeSnapshotAsync } }));

vi.mock('expo-file-system', () => ({
  File: class {
    readonly delete: () => void;

    constructor(uri: string) {
      this.delete = () => phone.thrown(uri);
    }
  },
}));

const endFrameEXP = vi.fn();

const ANSWERS = {
  drawingBufferWidth: 480,
  drawingBufferHeight: 320,
  endFrameEXP,
  getParameter: (name: string) => (name === 'VERSION' ? 'WebGL 2.0' : [0, 0, 0, 0]),
  getContextAttributes: () => ({ alpha: true }),
  getShaderPrecisionFormat: () => ({ precision: 23 }),
};

/** A view that draws nothing. A constant is its own name, and a call answers nothing. */
const VIEW = new Proxy(ANSWERS, {
  get: (answers, name) => {
    const isConstant = String(name) === String(name).toUpperCase();
    return Reflect.get(answers, name) ?? (isConstant ? name : () => null);
  },
});

const VIEW_CONTEXT: unknown = VIEW;

function open(): ReturnType<typeof openRoot> {
  return Reflect.apply(openRoot, undefined, [VIEW]);
}

function set(root: ReturnType<typeof openRoot>, scene: ReactNode, frameloop?: 'demand') {
  return act(() => Promise.resolve(root.set(scene, frameloop ?? 'never')));
}

const shape = vi.fn();
const target = new WebGLRenderTarget(8, 8);

function Watcher() {
  useFrame(({ size, viewport }) => shape({ ...size, dpr: viewport.dpr }));
  return null;
}

function PaintsATexture() {
  useFrame(({ gl, scene, camera }) => {
    gl.setRenderTarget(target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
  });
  return null;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  endFrameEXP.mockClear();
  shape.mockClear();
  phone.takeSnapshotAsync.mockClear();
  phone.thrown.mockClear();
});

describe('openRoot', () => {
  it('draws on every pixel of the view, and hands the frame to the screen', async () => {
    const root = open();

    await set(root, createElement(Watcher), 'demand');

    await vi.waitFor(() => expect(endFrameEXP).toHaveBeenCalled());
    expect(shape).toHaveBeenCalledWith({ width: 480, height: 320, top: 0, left: 0, dpr: 1 });
    root.close();
  });

  it('gives the context of the view to a part that asks the canvas for one', async () => {
    const root = open();
    const asked = vi.fn();

    await set(
      root,
      createElement(() => {
        asked(useThree(({ gl }) => gl.domElement).getContext('webgl2') === VIEW_CONTEXT);
        return null;
      }),
    );

    expect(asked).toHaveBeenLastCalledWith(true);
    root.close();
  });

  it('does not show what is drawn into a texture on the way', async () => {
    const root = open();

    await set(
      root,
      [
        createElement(Watcher, { key: 'watcher' }),
        createElement(PaintsATexture, { key: 'texture' }),
      ],
      'demand',
    );

    await vi.waitFor(() => expect(endFrameEXP).toHaveBeenCalled());
    expect(endFrameEXP).toHaveBeenCalledTimes(shape.mock.calls.length);
    root.close();
  });

  it('draws nothing until it is opened, then one frame once what it needs is ready', async () => {
    const root = open();
    await set(root, createElement(Watcher));
    const before = [shape.mock.calls.length, endFrameEXP.mock.calls.length];
    let framesWhenReady = -1;
    phone.takeSnapshotAsync.mockImplementationOnce(() => {
      framesWhenReady = shape.mock.calls.length;
      return Promise.resolve({ localUri: 'file:///cache/first.jpg' });
    });

    await root.open();

    expect(before).toEqual([0, 0]);
    expect(framesWhenReady).toBe(0);
    expect(shape).toHaveBeenCalledOnce();
    root.close();
  });

  it('says that the view is gone when the phone took it back', async () => {
    const root = open();
    await set(root, createElement(Watcher));
    phone.takeSnapshotAsync.mockRejectedValueOnce(new Error('GLContext not found'));

    const sight = await root.open();

    expect(sight).toBe('gone');
    expect(shape).not.toHaveBeenCalled();
    root.close();
  });

  it('waits for the scene, which a root puts there in its own time', async () => {
    const root = open();
    const opening = root.open();
    await Promise.resolve();
    const before = phone.takeSnapshotAsync.mock.calls.length;

    await set(root, createElement(Watcher));
    const sight = await opening;

    expect(before).toBe(0);
    expect(sight).toBe('open');
    expect(shape).toHaveBeenCalledOnce();
    root.close();
  });

  it('keeps none of the snapshots it takes to hear that a frame is done', async () => {
    const root = open();
    await set(root, createElement(Watcher));

    await root.open();

    expect(phone.thrown.mock.calls).toEqual([
      ['file:///cache/corner.jpg'],
      ['file:///cache/corner.jpg'],
    ]);
    root.close();
  });

  it('opens at the start, and moves the scene on by the time that went by', async () => {
    const steps: number[] = [];
    const moments = [100, 116, 132];
    vi.stubGlobal('requestAnimationFrame', (next: (now: number) => void) => {
      const now = moments.shift();
      if (now) {
        queueMicrotask(() => next(now));
      }
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    const root = open();
    await set(
      root,
      createElement(() => {
        useFrame((_, seconds) => {
          steps.push(Math.round(1000 * seconds));
        });
        return null;
      }),
    );

    await root.open();
    const stop = root.play(() => undefined);
    await vi.waitFor(() => expect(steps).toHaveLength(4));
    stop();

    expect(steps).toEqual([0, 100, 16, 16]);
    root.close();
  });
});
