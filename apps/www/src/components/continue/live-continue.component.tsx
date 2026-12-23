import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Device } from '#site/components/devices/device.component';
import { Screen } from '#site/components/devices/screen.component';
import { Standing } from '#site/components/devices/standing.component';
import type { SceneFilm } from '#site/components/scene/film-scene.component';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { onStage } from '#site/components/scene/on-stage';
import { useStart } from '#site/components/scene/use-start.hook';
import { Television } from '#site/components/things/television.component';
import { usePlayer, useShot } from '#site/components/things/use-player.hook';
import { doneAt, FRAMINGS, handOverAt } from '#site/lib/continue/hand-over';
import { PHONE, TV } from '#site/lib/devices/plan';

const LYING = { wide: PHONE.tall, tall: PHONE.wide, round: PHONE.round };

const AT_HAND = { at: [0.74, 0.272, 0.85], turn: -11, lean: 9, larger: 2.157 } as const;

function Screens({ film, begin }: Readonly<Pick<SceneFilm, 'film' | 'begin'>>) {
  const shot = useShot(film);
  const television = usePlayer(shot, TV);
  const phone = usePlayer(shot, LYING);
  const clock = useRef(0);
  useStart(begin);
  useFrame((_, seconds) => {
    clock.current += seconds;
    const over = handOverAt(clock.current);
    const done = doneAt(clock.current);
    television.play({ done, on: 1 - 0.94 * over });
    phone.play({ done, on: 0.04 + 0.96 * over });
  });
  return (
    <>
      <MirrorFloor wide={9} deep={7} />
      <group position={[-0.22, 0, -0.2]}>
        <Television picture={television} />
      </group>
      <Standing stand={AT_HAND}>
        <group rotation-z={Math.PI / 2}>
          <Device of="phone" />
        </group>
        <Screen outline={LYING} picture={phone} />
      </Standing>
    </>
  );
}

/** A film that stops on a television and goes on, at the same second, on a phone. */
export const LiveContinue = onStage(FRAMINGS, Screens);
