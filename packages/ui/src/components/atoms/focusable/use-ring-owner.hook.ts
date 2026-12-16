import { type RefObject, useCallback, useMemo, useState } from 'react';
import { type StyleScope, sharedStyle } from '#ui/core';
import { useStyleScope } from '#ui/core/style-context';
import type { Radius } from '#ui/core/tokens/layout';
import type { FocusRingPart } from '#ui/lib/focus-ring/focus-ring-part';
import { type RingPlacement, ringOf, useRingScope } from '#ui/lib/focus-ring/ring-scope';
import { useRingShapeCheck } from '#ui/lib/focus-ring/ring-shape-check.hook';

const INSIDE: ReadonlySet<string> = new Set(['inside', 'focusInset', 'focusEdge']);

function placementOf(
  ring: boolean | RingPlacement,
  scoped: RingPlacement | undefined,
): RingPlacement {
  if (typeof ring === 'string') {
    return INSIDE.has(ring) ? 'inside' : 'outside';
  }
  return scoped ?? 'outside';
}

const cornerOf = (placement: RingPlacement, corner: Radius | undefined, scope: StyleScope) =>
  placement !== 'inside' || corner === undefined
    ? null
    : sharedStyle(`ring-scope:corner:${corner}`, { radius: corner }, scope);

interface RingOwnerInput {
  ring: boolean | RingPlacement;
  visible: boolean;
  hovered: boolean;
  inert: boolean;
  box: RefObject<unknown>;
  label: string | undefined;
}

/** The ring a <Focusable> draws: the placement it names or its container's,
 *  on itself unless a <FocusRing> inside has taken it. `corner` is the shape a
 *  container hands a member that states none, laid under the control's own. */
export function useRingOwner({
  ring,
  visible,
  hovered,
  inert,
  box,
  label,
}: Readonly<RingOwnerInput>) {
  const scoped = useRingScope();
  const style = useStyleScope();
  const placement = placementOf(ring, scoped?.placement);
  const lit = hovered && !inert;
  const ringToken = ringOf(placement);
  const corner = cornerOf(placement, scoped?.corner, style);
  const [parts, setParts] = useState(0);
  const claim = useCallback(() => {
    setParts((count) => count + 1);
    return () => setParts((count) => count - 1);
  }, []);
  const part = useMemo<FocusRingPart>(
    () => ({ visible, hovered: lit, token: ring === false ? null : ringToken, claim }),
    [visible, lit, ring, ringToken, claim],
  );
  const showRing = ring !== false && parts === 0;
  useRingShapeCheck({ box, label, showRing, visible, hovered: lit });
  return { ringToken, showRing, part, corner };
}
