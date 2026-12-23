import { Device } from '#site/components/devices/device.component';
import { DiskBox } from '#site/components/machines/disk-box.component';
import { MirrorFloor } from '#site/components/scene/mirror-floor.component';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import { Air } from '#site/components/things/air.component';
import { Laptop } from '#site/components/things/laptop.component';
import { FRAMINGS, PLACES } from '#site/lib/machines/plan';

/** Three machines that KROMA runs on: one with disks, a laptop and a small computer. */
export function LiveMachines() {
  return (
    <StageCanvas framings={FRAMINGS}>
      <pointLight color="#c4d2ff" intensity={16} position={[-1.9, 1.7, 1.3]} distance={3} />
      <pointLight color="#ffdcc0" intensity={16} position={[1.9, 1.6, 1.3]} distance={3} />
      <Air color="#4f63d8" at={[PLACES.disks, 0.45, -0.7]} wide={3.8} strength={0.4} />
      <Air color="#d98a4a" at={[PLACES.small, 0.35, -0.7]} wide={3.8} strength={0.32} />
      <MirrorFloor wide={7} deep={5} />
      <group position-x={PLACES.disks} rotation-y={0.2}>
        <DiskBox />
      </group>
      <group position-x={PLACES.laptop}>
        <Laptop shows="spring" light="#5f8fae" />
      </group>
      <group position-x={PLACES.small} rotation-y={-0.24}>
        <Device of="computer" />
      </group>
    </StageCanvas>
  );
}
