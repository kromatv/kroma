import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { PlaneGeometry, SRGBColorSpace, type Texture, TextureLoader, VideoTexture } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TelevisionPicture } from '#site/lib/scene/television';

const WIDE = 2.6;
const TALL = (WIDE * 9) / 16;
const EDGE = 0.02;

/** How high its lower edge is, and how far behind the letters it stands. */
const LOW = 0.42;
const BEHIND = 0.72;

const SCREEN = new PlaneGeometry(WIDE, TALL);
const CASE = new RoundedBoxGeometry(WIDE + 2 * EDGE, TALL + 2 * EDGE, 0.05, 4, 0.02);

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
    <group position={[0, LOW + TALL / 2, -BEHIND]}>
      <mesh geometry={CASE} position-z={-0.028} dispose={null}>
        <meshStandardMaterial color="#08080b" roughness={0.3} metalness={0.6} />
      </mesh>
      <Screen {...props} />
      <mesh position={[0, -(TALL + LOW) / 2, -0.06]}>
        <boxGeometry args={[0.5, LOW, 0.03]} />
        <meshStandardMaterial color="#0c0c10" roughness={0.4} metalness={0.6} />
      </mesh>
    </group>
  );
}
