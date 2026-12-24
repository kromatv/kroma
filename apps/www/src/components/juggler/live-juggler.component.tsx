import { Kromie, type Mood } from '@kromatv/kromies';
import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { useThree } from '@react-three/fiber';
import { useCallback } from 'react';
import { MathUtils, Vector3 } from 'three';
import { ModuleTile } from '#site/components/juggler/module-tile.component';
import { Podium } from '#site/components/scene/podium.component';
import { Shafts } from '#site/components/scene/shafts.component';
import { SceneCanvas } from '#site/components/scene/scene-canvas.component';
import { onOrbit, type Orbit } from '#site/lib/scene/orbit';

const FIELD_OF_VIEW = 20;

const WIDE: Orbit = { wide: 1.42, deep: 0.95, high: 0.4, tilt: 0.5, seconds: 60 };
const NARROW: Orbit = { ...WIDE, wide: 0.86, deep: 0.75, high: 0.5, tilt: 0.62 };

const TALL = 1.95;

const STEP = { radius: 0.55, tall: 0.26 } as const;

const orbitFor = (aspect: number) => (aspect > 1.25 ? WIDE : NARROW);

const AT = new Vector3(0, 0.4, 0);
const FROM = new Vector3();

function view(aspect: number) {
  const across = 2 * orbitFor(aspect).wide + 0.45;
  const tall = Math.max(TALL, across / aspect);
  const away = tall / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW) / 2);
  return { from: FROM.set(0, AT.y + 0.17 * away, away), at: AT };
}

export interface LiveJugglerProps {
  /** One for each module, as an address. */
  icons: readonly string[];
  /** Told which ones are juggled, by their place among the icons. */
  onTurn?: (juggled: readonly number[]) => void;
  /** Defaults to `joy`. */
  mood?: Mood;
  /** Whether the lamps of a stage shine behind it. */
  lamps?: boolean;
}

function Scene({ icons, onTurn, mood = 'joy', lamps = false }: Readonly<LiveJugglerProps>) {
  const orbit = orbitFor(useThree(({ size }) => size.width / size.height));
  const waits = useCallback(
    (item: number, seconds: number) => onOrbit(orbit, item / icons.length, seconds),
    [orbit, icons.length],
  );
  return (
    <>
      {lamps ? <Shafts below={STEP.tall} /> : null}
      <Podium {...STEP} color={WHEEL_COLORS[1]} />
      <Kromie.Set>
        <Kromie.Root who="pop" mood={mood} move="juggle">
          <Kromie.Halo />
          <Kromie.Juggled waits={waits} onTurn={onTurn}>
            {icons.map((icon) => (
              <ModuleTile key={icon} icon={icon} isLit={lamps} />
            ))}
          </Kromie.Juggled>
        </Kromie.Root>
      </Kromie.Set>
    </>
  );
}

/** A Kromie that juggles the modules. Each one comes in from the ring they turn on, is thrown a
 *  few times, and goes back. */
export function LiveJuggler(props: Readonly<LiveJugglerProps>) {
  return (
    <SceneCanvas fieldOfView={FIELD_OF_VIEW} view={view} lights={<Kromie.Lights />}>
      <Scene {...props} />
    </SceneCanvas>
  );
}
