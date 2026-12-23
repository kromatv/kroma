import { useEffect, useMemo } from 'react';
import { MirrorFloor as Floor, type MirrorFloorSize } from '#site/lib/scene/mirror-floor';

/** The black polished floor of a stage. All that stands on it is seen again in it. */
export function MirrorFloor({ wide, deep }: Readonly<MirrorFloorSize>) {
  const floor = useMemo(() => new Floor({ wide, deep }), [wide, deep]);
  useEffect(() => () => floor.dispose(), [floor]);
  return <primitive object={floor} />;
}
