import { useThree } from '@react-three/fiber';
import { InTheHand } from '#site/components/devices/in-the-hand.component';
import { useFilm } from '#site/components/devices/use-film.hook';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import { useStart } from '#site/components/scene/use-start.hook';
import { Television } from '#site/components/things/television.component';
import { useReelLight } from '#site/components/things/use-reel-light.hook';
import { devicesBefore } from '#site/lib/devices/before';
import { FRAMINGS, TALL, WIDE } from '#site/lib/devices/plan';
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

const BEFORE = { wide: devicesBefore(WIDE), tall: devicesBefore(TALL) };

function Devices({ film, on, begin }: Readonly<Omit<LiveDevicesProps, 'isHeld'>>) {
  const picture = useFilm(film, on);
  const shape = shapeOf(useThree(({ size }) => size.width / size.height));
  const stands = STANDS[shape];
  const light = useReelLight(film);
  useStart(begin);
  return (
    <>
      <MirrorFloor wide={9} deep={7} />
      <Television picture={picture} light={light} before={BEFORE[shape]} />
      {(['laptop', 'tablet', 'phone'] as const).map((of) => {
        const stand = stands[of];
        return stand && <InTheHand key={of} of={of} stand={stand} on={on} light={light} />;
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
