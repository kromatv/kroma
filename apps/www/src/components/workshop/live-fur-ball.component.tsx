import { useEffect, useMemo } from 'react';
import { StageCanvas } from '#site/components/scene/stage-canvas.component';
import type { Framings } from '#site/lib/scene/stage-view';
import { FurBall, type Groomed } from '#site/lib/workshop/fur-ball';

const FRAMINGS: Framings = {
  wide: { across: 3.4, tall: 2.95, middle: 0 },
  tall: { across: 2.9, tall: 2.95, middle: 0 },
};

function Ball(groomed: Readonly<Groomed>) {
  const ball = useMemo(() => new FurBall(), []);
  useEffect(() => () => ball.dispose(), [ball]);
  useEffect(() => ball.groom(groomed), [ball, groomed]);
  return <primitive object={ball} />;
}

export function LiveFurBall(groomed: Readonly<Groomed>) {
  return (
    <StageCanvas framings={FRAMINGS} lights={null}>
      <Ball {...groomed} />
    </StageCanvas>
  );
}
