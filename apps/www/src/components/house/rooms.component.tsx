import { useFrame, useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import { RedFormat } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import films from '#site/assets/house/films.webp';
import house from '#site/assets/house/house.glb?url';
import lamps from '#site/assets/house/lamps.webp';
import posters from '#site/assets/house/posters.webp';
import screens from '#site/assets/house/screens.webp';
import ways from '#site/assets/house/ways.webp';
import { usePictures } from '#site/components/scene/use-picture.hook';
import { HouseModel } from '#site/lib/house/house-model';
import { inItsColors } from '#site/lib/scene/in-its-colors';
import type { PictureFile, Reading } from '#site/lib/scene/pictures';
import type { Shape } from '#site/lib/house/view';

const PICTURE: Reading = { from: 'from-image', finish: inItsColors };
const LIGHT: Reading = { from: 'from-image', finish: () => undefined };
const GREY: Reading = {
  from: 'from-image',
  finish: (sheet) => {
    sheet.format = RedFormat;
  },
};

const FILES: readonly PictureFile[] = [
  { address: lamps, reading: GREY },
  { address: ways, reading: LIGHT },
  { address: screens, reading: LIGHT },
  { address: posters, reading: PICTURE },
  { address: films, reading: PICTURE },
];

function useHouse(shape: Shape): HouseModel | null {
  const { scene } = useLoader(GLTFLoader, house, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const pictures = usePictures(FILES);
  return useMemo(() => {
    const [lit, along, glow, walls, reel] = pictures;
    return lit && along && glow && walls && reel
      ? new HouseModel(
          scene.children,
          { lamps: lit, ways: along, screens: glow, posters: walls, films: reel },
          shape,
        )
      : null;
  }, [scene, pictures, shape]);
}

/** The house and its cables. */
export function Rooms({ shape }: Readonly<{ shape: Shape }>) {
  const model = useHouse(shape);
  useFrame(({ gl, size }, seconds) => model?.step(seconds, size.height * gl.getPixelRatio()));
  return model && <primitive object={model} />;
}
