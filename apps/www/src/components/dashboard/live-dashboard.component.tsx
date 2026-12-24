import { Kromie } from '@kromatv/kromies';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import { Air } from '#site/components/things/air.component';
import { Laptop } from '#site/components/things/laptop.component';
import type { Framings } from '#site/lib/scene/stage-view';

const FRAMINGS: Framings = {
  wide: { across: 2.4, tall: 1.12, middle: 0.27, above: 0.17 },
  tall: { across: 1.9, tall: 1.4, middle: 0.27, above: 0.17 },
};

/** The dashboard of KROMA on a laptop, and the Kromie that keeps an eye on it. */
export function LiveDashboard() {
  return (
    <StageCanvas framings={FRAMINGS}>
      <pointLight
        color="#ffeedd"
        intensity={5}
        position={[-1.1, 1, 1.3]}
        distance={1.9}
        decay={1}
      />
      <Air color="#6366f1" at={[0.24, 0.4, -0.5]} wide={3.6} strength={0.5} />
      <MirrorFloor wide={6} deep={5} />
      <group position-x={0.24} rotation-y={-0.16}>
        <Laptop shows="dashboard" light="#6f76a8" />
      </group>
      <Kromie.Set lamps={0.8}>
        <group position={[-0.62, 0, 0.1]} rotation-y={0.42} scale={0.72}>
          <Kromie.Root who="kiwi" mood="happy" move="think">
            <Kromie.Halo />
            <Kromie.Glasses />
          </Kromie.Root>
        </group>
      </Kromie.Set>
    </StageCanvas>
  );
}
