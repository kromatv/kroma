import { useFrame } from '@react-three/fiber';
import { useCallback, useMemo } from 'react';
import { Vector4 } from 'three';
import { Device } from '#site/components/devices/device.component';
import { ScreenGlow } from '#site/components/devices/screen-glow.component';
import { Screen } from '#site/components/devices/screen.component';
import { Standing } from '#site/components/devices/standing.component';
import type { SceneFilm } from '#site/components/scene/film-scene.component';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { onStage } from '#site/components/scene/on-stage';
import { useStart } from '#site/components/scene/use-start.hook';
import { Television } from '#site/components/things/television.component';
import { usePlayer, useShot } from '#site/components/things/use-player.hook';
import { useReelLight } from '#site/components/things/use-reel-light.hook';
import { FRAMINGS, HandOver } from '#site/lib/continue/hand-over';
import { PHONE, TV } from '#site/lib/devices/plan';

const LYING = { wide: PHONE.tall, tall: PHONE.wide, round: PHONE.round };

const AT_HAND = { at: [0.74, 0.272, 0.85], turn: -11, lean: 9, larger: 2.157 } as const;

/** The phone, as a ball that keeps the light of the television from the floor. */
const BEFORE = [new Vector4(0.96, -0.6, 1.05, 0.38)];

/** The film on both screens, at the same second, and the light of each. */
function useBoth(film: HTMLVideoElement) {
  const shot = useShot(film);
  const television = usePlayer(shot, TV);
  const phone = usePlayer(shot, LYING);
  const over = useMemo(() => new HandOver(), []);
  const onTelevision = useCallback(() => over.on.television, [over]);
  const onPhone = useCallback(() => over.on.phone, [over]);
  useFrame((_, seconds) => {
    const done = over.step(seconds);
    television.play({ done, on: over.on.television });
    phone.play({ done, on: over.on.phone });
  }, -2);
  return {
    television: { picture: television, light: useReelLight(film, onTelevision) },
    phone: { picture: phone, light: useReelLight(film, onPhone) },
  };
}

function Screens({ film, begin }: Readonly<Pick<SceneFilm, 'film' | 'begin'>>) {
  const { television, phone } = useBoth(film);
  useStart(begin);
  return (
    <>
      <MirrorFloor wide={9} deep={7} />
      <group position={[-0.22, 0, -0.2]}>
        <Television {...television} before={BEFORE} />
      </group>
      <Standing stand={AT_HAND}>
        <group rotation-z={Math.PI / 2}>
          <Device of="phone" />
        </group>
        <Screen outline={LYING} picture={phone.picture} />
        <ScreenGlow outline={LYING} light={phone.light} strength={1.6} />
      </Standing>
    </>
  );
}

/** A film that stops on a television and goes on, at the same second, on a phone. */
export const LiveContinue = onStage(FRAMINGS, Screens);
