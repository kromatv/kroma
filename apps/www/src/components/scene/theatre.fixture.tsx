import { createRoot, extend, type RootState } from '@react-three/fiber';
import { act, type ReactNode } from 'react';
import {
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  Texture,
  TextureLoader,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, vi } from 'vitest';
import { rendererByHand } from '#site/lib/scene/renderer.fixture';

const NOTHING = () => undefined;
const SQUARE = { width: 400, height: 400 };

const PARTS = {
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
};

/** Answers every model with an empty group of its name, and every picture with a texture. */
export function propsByHand(): void {
  vi.spyOn(GLTFLoader.prototype, 'load').mockImplementation((src, onLoad) => {
    const scene = new Group();
    scene.name = src;
    Reflect.apply(onLoad, undefined, [{ scene }]);
  });
  vi.spyOn(TextureLoader.prototype, 'load').mockImplementation((src, onLoad) => {
    const picture = new Texture<HTMLImageElement>();
    picture.name = src;
    onLoad?.(picture);
    return picture;
  });
}

/** Puts parts on a stage that draws nothing, and lets a test move its clock. */
export async function perform(parts: ReactNode, size = SQUARE) {
  extend(PARTS);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const domElement = document.createElement('canvas');
  const { renderer } = rendererByHand({ wide: size.width, tall: size.height });
  const root = createRoot(domElement);
  const gl = { ...renderer, domElement, setSize: NOTHING, setPixelRatio: NOTHING };
  await root.configure({
    frameloop: 'never',
    gl,
    size: { ...size, top: 0, left: 0 },
  });
  const show = async (next: ReactNode): Promise<RootState> => {
    const store = await act(() => Promise.resolve(root.render(next)));
    return store.getState();
  };
  const state = await show(parts);
  await act(() => vi.waitFor(() => expect(state.scene.children).not.toEqual([])));
  return {
    state,
    show,
    wait: (seconds: number) => act(() => Promise.resolve(state.advance(seconds))),
    leave: () => act(() => Promise.resolve(root.unmount())),
  };
}

/** Every material of a kind on the stage, from the first drawn to the last. */
export function materials<Kind extends Material>(
  scene: Object3D,
  kind: new (...args: never[]) => Kind,
): Kind[] {
  const found: Kind[] = [];
  scene.traverse((shape) => {
    if (shape instanceof Mesh && shape.material instanceof kind) {
      found.push(shape.material);
    }
  });
  return found;
}
