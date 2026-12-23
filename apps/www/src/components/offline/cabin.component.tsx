import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { type Material, Mesh, type Object3D, type Texture, TextureLoader } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import cabin from '#site/assets/plane/cabin.glb?url';
import light from '#site/assets/plane/cabin.webp';
import { cabinMaterial, LAYERS } from '#site/lib/offline/cabin';
import { inItsColors } from '#site/lib/scene/in-its-colors';

function dress(part: Object3D, material: Material): void {
  part.traverse((shape) => {
    if (shape instanceof Mesh) {
      shape.material = material;
    }
  });
}

function litBy(picture: Texture, model: Object3D): Material[] {
  return LAYERS.map((layer) => {
    const material = cabinMaterial(picture, layer);
    const part = model.getObjectByName(layer);
    if (part) {
      dress(part, material);
    }
    return material;
  });
}

/** The cabin of KROMA Airlines, on the side of the windows. */
export function Cabin() {
  const { scene } = useLoader(GLTFLoader, cabin, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const drawn = useLoader(TextureLoader, light);
  const { model, layers } = useMemo(() => {
    const picture = drawn.clone();
    inItsColors(picture);
    const own = scene.clone();
    return { model: own, layers: litBy(picture, own) };
  }, [drawn, scene]);
  useEffect(() => () => layers.forEach((layer) => layer.dispose()), [layers]);
  return <primitive object={model} />;
}
