import type { ComponentType } from 'react';
import { Color } from 'three';
import { Device } from '#site/components/devices/device.component';
import { InTheHand } from '#site/components/devices/in-the-hand.component';
import { useFilm } from '#site/components/devices/use-film.hook';
import { DiskBox } from '#site/components/machines/disk-box.component';
import { useStart } from '#site/components/scene/use-start.hook';
import { Air } from '#site/components/things/air.component';
import { Television } from '#site/components/things/television.component';
import { useReelLight } from '#site/components/things/use-reel-light.hook';
import { STANDS, type StageId } from '#site/lib/download-stage/plan';

export interface StageFilm {
  film: HTMLVideoElement;
  /** Which film of the reel is on. */
  on: number;
  /** Starts the film. What it gives back is called when the scene is gone. */
  begin: () => () => void;
}

function OneTelevision({ film, on, begin }: Readonly<StageFilm>) {
  const picture = useFilm(film, on);
  const light = useReelLight(film);
  useStart(begin);
  return <Television picture={picture} light={light} />;
}

function OneLaptop({ film, on, begin }: Readonly<StageFilm>) {
  const light = useReelLight(film);
  useStart(begin);
  return <InTheHand of="laptop" stand={STANDS.laptop} on={on} light={light} shine={0.8} />;
}

function OnePhone({ film, on, begin }: Readonly<StageFilm>) {
  const light = useReelLight(film);
  useStart(begin);
  return <InTheHand of="phone" stand={STANDS.phone} on={on} light={light} />;
}

function Slates({ film, on, begin }: Readonly<StageFilm>) {
  const light = useReelLight(film);
  useStart(begin);
  return (
    <>
      <InTheHand of="tablet" stand={STANDS.tablet} on={on} light={light} />
      <InTheHand of="phone" stand={STANDS.phoneBeside} on={on} light={light} />
    </>
  );
}

/** The mean colour of the picture it shows. */
const DUSK = new Color('#4c433d');

function Handheld() {
  return <InTheHand of="handheld" stand={STANDS.handheld} on={0} light={() => DUSK} />;
}

function Disks() {
  return (
    <>
      <Air color="#4f63d8" at={[0, 0.4, -0.7]} wide={2.7} strength={0.5} />
      <group rotation-y={-0.24}>
        <DiskBox />
      </group>
    </>
  );
}

function Machines() {
  return (
    <>
      <Air color="#4f63d8" at={[-0.2, 0.4, -0.7]} wide={3.2} strength={0.5} />
      <group position-x={-0.5} rotation-y={0.2}>
        <DiskBox />
      </group>
      <group position={[0.5, 0, 0.1]} rotation-y={-0.24}>
        <Device of="computer" />
      </group>
    </>
  );
}

/** What stands on the stage. */
export const STAGE_THINGS: Readonly<Record<StageId, ComponentType<StageFilm>>> = {
  television: OneTelevision,
  handheld: Handheld,
  phone: OnePhone,
  slates: Slates,
  laptop: OneLaptop,
  disks: Disks,
  server: Machines,
};
