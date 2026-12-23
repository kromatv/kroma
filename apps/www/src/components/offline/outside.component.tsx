import { useEffect, useMemo } from 'react';
import { RepeatWrapping, type Texture } from 'three';
import banksPicture from '#site/assets/plane/banks.webp';
import { usePicture } from '#site/components/scene/use-picture.hook';
import { BANKS, type Bank, bankMaterial } from '#site/lib/offline/banks';
import { skyMaterial } from '#site/lib/offline/sky';
import { inItsColors } from '#site/lib/scene/in-its-colors';
import type { Reading } from '#site/lib/scene/pictures';

const ALL_AROUND: Reading = {
  from: 'flipY',
  finish: (texture) => {
    texture.wrapS = RepeatWrapping;
    inItsColors(texture);
  },
};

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
  const banks = usePicture(banksPicture, ALL_AROUND);
  return (
    <>
      <Sky />
      {BANKS.map((bank, before) => (
        <PassingBank key={bank.wide} banks={banks} bank={bank} before={before} />
      ))}
    </>
  );
}
