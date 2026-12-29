import { type CSSProperties, useEffect, useEffectEvent, useRef } from 'react';
import { watchSight } from '#ui/lib/dom/dom';
import type { InSightProps } from './in-sight.component';
import { ENOUGH } from './sight';

const COVER: CSSProperties = { position: 'absolute', inset: 0, pointerEvents: 'none' };

/** Covers its parent, draws nothing, and says whether the parent can be seen.
 *  One the engine cannot measure counts as seen. */
export function InSight({ onChange }: Readonly<InSightProps>) {
  const held = useRef<HTMLDivElement>(null);
  const told = useEffectEvent(onChange);

  useEffect(
    () => (held.current ? watchSight(held.current, ENOUGH, (inSight) => told(inSight)) : undefined),
    [],
  );

  return <div ref={held} style={COVER} />;
}
