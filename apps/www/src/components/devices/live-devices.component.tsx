import { useThree } from '@react-three/fiber';
import { type ReactNode, useEffect } from 'react';
import { Device } from '#site/components/devices/device.component';
import { Screen } from '#site/components/devices/screen.component';
import { Standing } from '#site/components/devices/standing.component';
import { useFilm } from '#site/components/devices/use-film.hook';
import { useScreen } from '#site/components/devices/use-screen.hook';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import { Television } from '#site/components/things/television.component';
import { FRAMINGS, LAPTOP, PHONE, type Stand, TABLET, TALL, WIDE } from '#site/lib/devices/plan';
import { shapeOf } from '#site/lib/scene/stage-view';

export interface LiveDevicesProps {
  film: HTMLVideoElement;
  /** Which film of the reel is on. */
  on: number;
  /** Called once the devices are there. What it gives back is called when they are gone. */
  begin: () => () => void;
  isHeld: boolean;
}

const STANDS = { wide: WIDE, tall: TALL };

function At({ stand, children }: Readonly<{ stand: Stand | undefined; children: ReactNode }>) {
  return stand ? <Standing stand={stand}>{children}</Standing> : null;
}

function InTheHand({ on }: Readonly<Pick<LiveDevicesProps, 'on'>>) {
  const stands = STANDS[shapeOf(useThree(({ size }) => size.width / size.height))];
  const laptop = useScreen('laptop', LAPTOP, on);
  const tablet = useScreen('tablet', TABLET, on);
  const phone = useScreen('phone', PHONE, on);
  return (
    <>
      <At stand={stands.laptop}>
        <Device of="laptop" />
        <Screen outline={LAPTOP} picture={laptop} />
      </At>
      <At stand={stands.tablet}>
        <Device of="tablet" />
        <Screen outline={TABLET} picture={tablet} />
      </At>
      <At stand={stands.phone}>
        <Device of="phone" />
        <Screen outline={PHONE} picture={phone} />
      </At>
    </>
  );
}

function Devices({ film, on, begin }: Readonly<Omit<LiveDevicesProps, 'isHeld'>>) {
  const picture = useFilm(film, on);
  useEffect(() => begin(), [begin]);
  return (
    <>
      <MirrorFloor wide={9} deep={7} />
      <Television picture={picture} />
      <InTheHand on={on} />
    </>
  );
}

/** KROMA on a television, a laptop, a tablet and a phone, all with the same film. */
export function LiveDevices({ isHeld, ...devices }: Readonly<LiveDevicesProps>) {
  return (
    <StageCanvas framings={FRAMINGS} isHeld={isHeld}>
      <Devices {...devices} />
    </StageCanvas>
  );
}
