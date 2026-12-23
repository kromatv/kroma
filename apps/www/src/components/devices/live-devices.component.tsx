import { useThree } from '@react-three/fiber';
import { Device } from '#site/components/devices/device.component';
import { Screen } from '#site/components/devices/screen.component';
import { Standing } from '#site/components/devices/standing.component';
import { useFilm } from '#site/components/devices/use-film.hook';
import { useScreen } from '#site/components/devices/use-screen.hook';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import { useStart } from '#site/components/scene/use-start.hook';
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

const SCREENS = { laptop: LAPTOP, tablet: TABLET, phone: PHONE };

interface InTheHandProps {
  of: keyof typeof SCREENS;
  stand: Stand;
  on: number;
}

function InTheHand({ of, stand, on }: Readonly<InTheHandProps>) {
  const picture = useScreen(of, SCREENS[of], on);
  return (
    <Standing stand={stand}>
      <Device of={of} />
      <Screen outline={SCREENS[of]} picture={picture} />
    </Standing>
  );
}

function Devices({ film, on, begin }: Readonly<Omit<LiveDevicesProps, 'isHeld'>>) {
  const picture = useFilm(film, on);
  const stands = STANDS[shapeOf(useThree(({ size }) => size.width / size.height))];
  useStart(begin);
  return (
    <>
      <MirrorFloor wide={9} deep={7} />
      <Television picture={picture} />
      {(['laptop', 'tablet', 'phone'] as const).map((of) => {
        const stand = stands[of];
        return stand && <InTheHand key={of} of={of} stand={stand} on={on} />;
      })}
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
