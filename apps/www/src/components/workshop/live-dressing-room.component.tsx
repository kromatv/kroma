import { Kromie } from '@kromatv/kromies';
import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { Podium } from '#site/components/scene/podium.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import type { Framings } from '#site/lib/scene/stage-view';
import { type Outfit, WHO, wornIn } from '#site/lib/workshop/wardrobe';

const FRAMINGS: Framings = {
  wide: { across: 1.6, tall: 1.1, middle: 0.4 },
  tall: { across: 1.3, tall: 1.12, middle: 0.4 },
};

const LIGHTS = <Kromie.Lights />;

export interface LiveDressingRoomProps {
  outfit: Outfit;
}

/** A Kromie in what the reader chose for it. */
export function LiveDressingRoom({ outfit }: Readonly<LiveDressingRoomProps>) {
  const { who, mood, move } = outfit;
  return (
    <StageCanvas framings={FRAMINGS} lights={LIGHTS}>
      <Podium radius={0.5} tall={0.05} color={WHEEL_COLORS[WHO.indexOf(who)] ?? ''} />
      <Kromie.Set>
        <Kromie.Root who={who} mood={mood} move={move}>
          <Kromie.Halo />
          {wornIn(outfit).map((part) => {
            const Part = Kromie[part];
            return <Part key={part} />;
          })}
        </Kromie.Root>
      </Kromie.Set>
    </StageCanvas>
  );
}
