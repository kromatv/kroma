import { useFrame, useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import { type Texture, TextureLoader } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import films from '#site/assets/house/films.webp';
import house from '#site/assets/house/house.glb?url';
import lamps from '#site/assets/house/lamps.webp';
import posters from '#site/assets/house/posters.webp';
import screens from '#site/assets/house/screens.webp';
import ways from '#site/assets/house/ways.webp';
import { HouseModel } from '#site/lib/house/house-model';
import { inItsColors } from '#site/lib/scene/in-its-colors';
import type { Shape } from '#site/lib/house/view';

const LIGHT = [lamps, ways, screens];
const PICTURES = [posters, films];

function fromTheTop(texture: Texture): void {
  texture.flipY = false;
}

function useHouse(shape: Shape): HouseModel | null {
  const { scene } = useLoader(GLTFLoader, house, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const light = useLoader(TextureLoader, LIGHT);
  const drawn = useLoader(TextureLoader, PICTURES);
  return useMemo(() => {
    [...light, ...drawn].forEach(fromTheTop);
    drawn.forEach(inItsColors);
    const [lit, along, glow] = light;
    const [walls, reel] = drawn;
    return lit && along && glow && walls && reel
      ? new HouseModel(
          scene.children,
          { lamps: lit, ways: along, screens: glow, posters: walls, films: reel },
          shape,
        )
      : null;
  }, [scene, light, drawn, shape]);
}

/** The house and its cables. */
export function Rooms({ shape }: Readonly<{ shape: Shape }>) {
  const model = useHouse(shape);
  useFrame(({ gl, size }, seconds) => model?.step(seconds, size.height * gl.getPixelRatio()));
  return model && <primitive object={model} />;
}
