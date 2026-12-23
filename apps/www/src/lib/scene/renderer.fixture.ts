import type { Vector2, WebGLRenderer } from 'three';
import { vi } from 'vitest';

/** A renderer that draws nothing, and writes down what it was asked to draw, and where. */
export function rendererByHand({ wide, tall }: { wide: number; tall: number }) {
  const drawn: { scene: unknown; camera: unknown; target: unknown }[] = [];
  let target: unknown = null;
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: (next: unknown) => {
      target = next;
    },
    getDrawingBufferSize: (size: Vector2) => size.set(wide, tall),
    clear: vi.fn(),
    render: (scene: unknown, camera: unknown) => {
      drawn.push({ scene, camera, target });
    },
  };
  const asked = (draw: (gl: WebGLRenderer) => void): void => {
    Reflect.apply(draw, undefined, [renderer]);
  };
  return { drawn, asked, renderer, target: () => target };
}
