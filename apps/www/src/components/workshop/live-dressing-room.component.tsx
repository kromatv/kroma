import { Kromie } from '@kromatv/kromies';
import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { Podium } from '#site/components/scene/podium.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import { Armchair, CUSHION } from '#site/components/workshop/armchair.component';
import type { Framings } from '#site/lib/scene/stage-view';
import { isInASeat, type Outfit, thrownIn, WHO, wornIn } from '#site/lib/workshop/wardrobe';

interface Setting {
  framings: Framings;
  /** Of the step it stands on. */
  radius: number;
}

const ALONE: Setting = {
  framings: {
    wide: { across: 1.6, tall: 1.1, middle: 0.4 },
    tall: { across: 1.3, tall: 1.12, middle: 0.4 },
  },
  radius: 0.5,
};

const UNDER_BALLS: Setting = {
  framings: {
    wide: { across: 1.6, tall: 1.4, middle: 0.55 },
    tall: { across: 1.3, tall: 1.42, middle: 0.55 },
  },
  radius: 0.5,
};

const BESIDE_A_LAPTOP: Setting = {
  framings: {
    wide: { across: 1.7, tall: 1.2, middle: 0.4 },
    tall: { across: 1.7, tall: 1.2, middle: 0.4 },
  },
  radius: 0.78,
};

function settingOf(outfit: Outfit): Setting {
  if (thrownIn(outfit) > 0) {
    return UNDER_BALLS;
  }
  return wornIn(outfit).includes('Laptop') ? BESIDE_A_LAPTOP : ALONE;
}

const LIGHTS = <Kromie.Lights />;

function Ball({ color }: Readonly<{ color: string }>) {
  return (
    <mesh>
      <sphereGeometry args={[0.075, 32, 24]} />
      <meshPhysicalMaterial color={color} roughness={0.35} clearcoat={0.6} />
    </mesh>
  );
}

function Thrown({ outfit }: Readonly<LiveDressingRoomProps>) {
  const balls = WHEEL_COLORS.filter((_, segment) => segment % 2 === 0).slice(0, thrownIn(outfit));
  return balls.length > 0 ? (
    <Kromie.Juggled>
      {balls.map((color) => (
        <Ball key={color} color={color} />
      ))}
    </Kromie.Juggled>
  ) : null;
}

export interface LiveDressingRoomProps {
  outfit: Outfit;
}

/** A Kromie in what the reader chose for it. */
export function LiveDressingRoom({ outfit }: Readonly<LiveDressingRoomProps>) {
  const { who, mood, move } = outfit;
  const { framings, radius } = settingOf(outfit);
  const isSeated = isInASeat(outfit);
  return (
    <StageCanvas framings={framings} lights={LIGHTS}>
      <Podium radius={radius} tall={0.05} color={WHEEL_COLORS[WHO.indexOf(who)] ?? ''} />
      <group position-y={isSeated ? CUSHION : 0}>
        {isSeated && <Armchair />}
        <Kromie.Set>
          <Kromie.Root who={who} mood={mood} move={move}>
            <Kromie.Halo />
            {wornIn(outfit).map((part) => {
              const Part = Kromie[part];
              return <Part key={part} />;
            })}
            <Thrown outfit={outfit} />
          </Kromie.Root>
        </Kromie.Set>
      </group>
    </StageCanvas>
  );
}
