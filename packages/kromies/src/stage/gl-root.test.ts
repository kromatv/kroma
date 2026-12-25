// @vitest-environment jsdom
import { useFrame } from '@react-three/fiber';
import { act, createElement, type ReactNode } from 'react';
import { WebGLRenderTarget } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Frameloop } from './canvas';
import { openRoot } from './gl-root';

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

function open(): ReturnType<typeof openRoot> {
  return Reflect.apply(openRoot, undefined, [VIEW]);
}

function draw(root: ReturnType<typeof openRoot>, frameloop: Frameloop, scene: ReactNode) {
  return act(() => Promise.resolve(root.draw(frameloop, scene)));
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
});

describe('openRoot', () => {
  it('draws on every pixel of the view, and hands the frame to the screen', async () => {
    const root = open();

    await draw(root, 'demand', createElement(Watcher));

    await vi.waitFor(() => expect(endFrameEXP).toHaveBeenCalled());
    expect(shape).toHaveBeenCalledWith({ width: 480, height: 320, top: 0, left: 0, dpr: 1 });
    root.close();
  });

  it('does not show what is drawn into a texture on the way', async () => {
    const root = open();

    await draw(root, 'demand', [
      createElement(Watcher, { key: 'watcher' }),
      createElement(PaintsATexture, { key: 'texture' }),
    ]);

    await vi.waitFor(() => expect(endFrameEXP).toHaveBeenCalled());
    expect(endFrameEXP).toHaveBeenCalledTimes(shape.mock.calls.length);
    root.close();
  });

  it('draws nothing while it is held, and starts again after', async () => {
    const root = open();
    const scene = createElement(Watcher);

    await draw(root, 'never', scene);
    const held = endFrameEXP.mock.calls.length;
    await draw(root, 'always', scene);

    await vi.waitFor(() => expect(endFrameEXP).toHaveBeenCalled());
    expect(held).toBe(0);
    root.close();
  });
});
