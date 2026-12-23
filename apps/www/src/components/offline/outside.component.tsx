import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { RepeatWrapping, type Texture, TextureLoader } from 'three';
import banksPicture from '#site/assets/plane/banks.webp';
import { BANKS, type Bank, bankMaterial } from '#site/lib/offline/banks';
import { skyMaterial } from '#site/lib/offline/sky';
import { inItsColors } from '#site/lib/scene/in-its-colors';

function around(texture: Texture): void {
  texture.wrapS = RepeatWrapping;
  inItsColors(texture);
}

function usePicture(source: string, finish: (texture: Texture) => void): Texture {
  const drawn = useLoader(TextureLoader, source);
  const picture = useMemo(() => {
    const own = drawn.clone();
    finish(own);
    return own;
  }, [drawn, finish]);
  useEffect(() => () => picture.dispose(), [picture]);
  return picture;
}

function Sky() {
  const sky = useMemo(() => skyMaterial(), []);
  useEffect(() => () => sky.dispose(), [sky]);
  return (
    <mesh material={sky} frustumCulled={false}>
      <planeGeometry args={[0.8, 0.6]} />
    </mesh>
  );
}

interface PassingBankProps {
  banks: Texture;
  bank: Bank;
  /** How many banks are farther away. */
  before: number;
}

function PassingBank({ banks, bank, before }: Readonly<PassingBankProps>) {
  const material = useMemo(() => bankMaterial(banks, bank), [banks, bank]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh material={material} frustumCulled={false} renderOrder={before + 1}>
      <planeGeometry />
    </mesh>
  );
}

/** A sea of clouds at sunset, seen from a plane. 0 is the reader, with the horizon in front. */
export function Outside() {
  const banks = usePicture(banksPicture, around);
  return (
    <>
      <Sky />
      {BANKS.map((bank, before) => (
        <PassingBank key={bank.wide} banks={banks} bank={bank} before={before} />
      ))}
    </>
  );
}
