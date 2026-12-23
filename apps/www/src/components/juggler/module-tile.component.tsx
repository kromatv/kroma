import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { CanvasTexture, ImageLoader, SRGBColorSpace } from 'three';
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

/** The icon of a module, as something to throw. */
export function ModuleTile({ icon }: Readonly<{ icon: string }>) {
  const image = useLoader(ImageLoader, icon);
  const texture = useMemo(() => drawn(image), [image]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh geometry={TILE} dispose={null}>
      <meshPhysicalMaterial
        color="#bcbcc2"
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
