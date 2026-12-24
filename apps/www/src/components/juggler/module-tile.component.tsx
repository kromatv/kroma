import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  type BufferGeometry,
  CanvasTexture,
  Color,
  ImageLoader,
  type Mesh,
  type MeshPhysicalMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { shoneOn } from '#site/lib/scene/shafts';
import { tileOf } from '#site/lib/scene/tile';

const SIDE = 256;

const TILE = tileOf(0.235);

/** An icon is a drawing with no size of its own, so it is drawn once at the size it is seen. */
function drawn(icon: HTMLImageElement): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIDE;
  canvas.height = SIDE;
  canvas.getContext('2d')?.drawImage(icon, 0, 0, SIDE, SIDE);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const PLACE = new Vector3();
const BASE = new Color('#bcbcc2');

export interface ModuleTileProps {
  icon: string;
  /** Whether the lamps of the stage shine on it. */
  isLit: boolean;
}

/** The icon of a module, as something to throw. It takes the colour of the light it goes
 *  through. */
export function ModuleTile({ icon, isLit }: Readonly<ModuleTileProps>) {
  const tile = useRef<Mesh<BufferGeometry, MeshPhysicalMaterial>>(null);
  useFrame(() => {
    if (isLit && tile.current) {
      const { material } = tile.current;
      shoneOn(tile.current.getWorldPosition(PLACE), material.color.setScalar(0));
      material.color.multiplyScalar(2.2).add(BASE);
    }
  });
  const image = useLoader(ImageLoader, icon);
  const texture = useMemo(() => drawn(image), [image]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh ref={tile} geometry={TILE} dispose={null}>
      <meshPhysicalMaterial
        color={BASE}
        map={texture}
        emissive="#ffffff"
        emissiveMap={texture}
        emissiveIntensity={0.3}
        roughness={0.5}
        clearcoat={0.35}
        clearcoatRoughness={0.3}
      />
    </mesh>
  );
}
