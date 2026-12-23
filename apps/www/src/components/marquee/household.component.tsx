import { Kromie } from '@kromatv/kromies';

/** How tall the letters are, in metres: what a small Kromie sits on. */
const TOP = 0.499;

/** The Kromie that is the O of KROMA, and two small ones that sit on the letters beside it. */
export function KromieOfTheName() {
  return (
    <>
      <Kromie.Set layers={16}>
        <group position={[0, 0, 0.12]} scale={1.13}>
          <Kromie.Root who="pop" mood="joy" move="wave" />
        </group>
      </Kromie.Set>
      <Kromie.Set layers={9}>
        <group position={[-0.62, TOP, 0]} scale={0.56}>
          <Kromie.Root who="coco" mood="happy" move="sit">
            <Kromie.Popcorn />
          </Kromie.Root>
        </group>
        <group position={[0.78, TOP, 0]} scale={0.56}>
          <Kromie.Root who="azu" mood="laugh" move="sit">
            <Kromie.CinemaGlasses />
          </Kromie.Root>
        </group>
      </Kromie.Set>
    </>
  );
}

/** Two that stand at the sides, with KROMA on a tablet and on a phone. */
export function KromiesAtTheSides() {
  return (
    <Kromie.Set layers={14}>
      <group position={[-1.95, 0, 0.35]} rotation-y={0.25} scale={1.05}>
        <Kromie.Root who="vio" mood="happy">
          <Kromie.Tablet />
        </Kromie.Root>
      </group>
      <group position={[1.85, 0, 0.35]} rotation-y={-0.1} scale={1.05}>
        <Kromie.Root who="kiwi" mood="joy">
          <Kromie.Phone />
          <Kromie.Cap />
        </Kromie.Root>
      </group>
    </Kromie.Set>
  );
}
