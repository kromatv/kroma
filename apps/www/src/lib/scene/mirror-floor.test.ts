import { OrthographicCamera, PerspectiveCamera, Scene, Vector2, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MirrorFloor } from './mirror-floor';
import { rendererByHand } from './renderer.fixture';

function eyeAt(high: number): PerspectiveCamera {
  const eye = new PerspectiveCamera(24, 2, 0.1, 50);
  eye.position.set(0, high, 5);
  eye.lookAt(0, 0.5, 0);
  eye.updateMatrixWorld();
  return eye;
}

function drawnUnder(camera: PerspectiveCamera | OrthographicCamera) {
  const floor = new MirrorFloor({ wide: 8, deep: 6 });
  const scene = new Scene().add(floor);
  const { drawn, asked, target } = rendererByHand({ wide: 801, tall: 400 });
  asked((gl) => Reflect.apply(floor.onBeforeRender, floor, [gl, scene, camera]));
  return { floor, drawn, target };
}

describe('MirrorFloor', () => {
  it('draws the scene once more, from as far below the floor as the reader is above it', () => {
    const { drawn, floor, target } = drawnUnder(eyeAt(1.5));

    const [below] = drawn;

    expect(drawn).toHaveLength(1);
    expect(below?.camera).toHaveProperty('position', new Vector3(0, -1.5, 5));
    expect(target()).toBeNull();
    expect(floor.visible).toBe(true);
  });

  it('draws it for every second picture, and at once when the size of the picture changes', () => {
    const floor = new MirrorFloor({ wide: 8, deep: 6 });
    const { drawn, asked } = rendererByHand({ wide: 800, tall: 400 });
    const larger = rendererByHand({ wide: 900, tall: 400 });
    const look = (by: typeof asked) =>
      by((gl) => Reflect.apply(floor.onBeforeRender, floor, [gl, new Scene(), eyeAt(1)]));

    look(asked);
    look(asked);
    look(asked);
    look(larger.asked);

    expect(drawn).toHaveLength(2);
    expect(larger.drawn).toHaveLength(1);
  });

  it('needs half the pixels of the picture', () => {
    const { floor } = drawnUnder(eyeAt(1));

    expect(floor.material.uniforms.uSize?.value).toEqual(new Vector2(401, 200));
  });

  it('shows nothing to an eye that has no place', () => {
    const { drawn } = drawnUnder(new OrthographicCamera());

    expect(drawn).toEqual([]);
  });

  it('gives back what it is made of', () => {
    const { floor } = drawnUnder(eyeAt(1));
    const gone = vi.fn();
    floor.geometry.addEventListener('dispose', gone);
    floor.material.addEventListener('dispose', gone);

    floor.dispose();

    expect(gone).toHaveBeenCalledTimes(2);
  });
});
