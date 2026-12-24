import { Block } from '#site/components/things/block.component';

/** Metres from the floor to the top of its cushion. */
export const CUSHION = 0.19;

const ARM = { wide: 0.13, tall: CUSHION + 0.15, deep: 0.46, round: 0.05 };

const VELVET = <meshStandardMaterial color="#26262e" roughness={0.85} envMapIntensity={0.35} />;

/** A seat with arms for one Kromie. The top of its cushion is at the ground of its group. */
export function Armchair() {
  const middle = ARM.tall / 2 - CUSHION;
  return (
    <group>
      <Block wide={0.64} tall={CUSHION} deep={0.4} round={0.045} at={[0, -CUSHION / 2, -0.09]}>
        {VELVET}
      </Block>
      <Block wide={0.86} tall={0.76} deep={0.17} round={0.07} at={[0, 0.76 / 2 - CUSHION, -0.215]}>
        {VELVET}
      </Block>
      <Block {...ARM} at={[0.37, middle, -0.09]}>
        {VELVET}
      </Block>
      <Block {...ARM} at={[-0.37, middle, -0.09]}>
        {VELVET}
      </Block>
    </group>
  );
}
