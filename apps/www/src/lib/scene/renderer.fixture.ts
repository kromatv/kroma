import type { Texture, Vector2, WebGLRenderer } from 'three';
import { vi } from 'vitest';

/** A renderer that draws nothing, and writes down what it was asked to draw, and where. */
export function rendererByHand({ wide, tall }: { wide: number; tall: number }) {
  const drawn: { scene: unknown; camera: unknown; target: unknown }[] = [];
  let target: unknown = null;
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: vi.fn((next: unknown) => {
      target = next;
    }),
    getDrawingBufferSize: (size: Vector2) => size.set(wide, tall),
    initTexture: vi.fn<(picture: Texture) => void>(),
    clear: vi.fn(),
    render: (scene: unknown, camera: unknown) => {
      drawn.push({ scene, camera, target });
    },
  };
  const asked = <Answer>(draw: (gl: WebGLRenderer) => Answer): Answer =>
    Reflect.apply(draw, undefined, [renderer]);
  return { drawn, asked, renderer, target: () => target };
}
