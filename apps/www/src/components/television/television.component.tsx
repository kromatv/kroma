import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector2,
  VideoTexture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TelevisionPicture } from '#site/lib/wall/television';

const WIDE = 2.6;
const TALL = (WIDE * 9) / 16;
const EDGE = 0.012;

/** Half of what the television is wide and tall, in metres. */
export const HALF = new Vector2(WIDE / 2 + EDGE, TALL / 2 + EDGE);

const SCREEN = new PlaneGeometry(WIDE, TALL);
const CASE = new RoundedBoxGeometry(2 * HALF.x, 2 * HALF.y, 0.035, 4, 0.012);

export interface TelevisionProps {
  film: HTMLVideoElement;
  /** Addresses of what KROMA shows over the film, one for each film of the reel. */
  menus: readonly string[];
  /** Which film is on. */
  on: number;
}

function inItsColors(texture: Texture): void {
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
}

function useShot(film: HTMLVideoElement): VideoTexture {
  const shot = useMemo(() => new VideoTexture(film), [film]);
  useEffect(() => () => shot.dispose(), [shot]);
  return shot;
}

function Screen({ film, menus, on }: Readonly<TelevisionProps>) {
  const shot = useShot(film);
  const drawn = useLoader(TextureLoader, [...menus]);
  const picture = useMemo(() => {
    [shot, ...drawn].forEach(inItsColors);
    return new TelevisionPicture(shot);
  }, [shot, drawn]);
  useEffect(() => () => picture.dispose(), [picture]);
  useFrame((_, seconds) => picture.show(drawn[on], seconds));
  return <mesh geometry={SCREEN} material={picture} dispose={null} />;
}

/** A television with KROMA on it, that plays a film. */
export function Television(props: Readonly<TelevisionProps>) {
  return (
    <>
      <mesh geometry={CASE} position-z={-0.019} dispose={null}>
        <meshStandardMaterial color="#17171b" roughness={0.32} metalness={1} />
      </mesh>
      <Screen {...props} />
    </>
  );
}
