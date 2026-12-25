import { type RefObject, useMemo, useState, useSyncExternalStore } from 'react';
import { type StyleScope, sharedStyle } from '#ui/core';
import { useStyleScope } from '#ui/core/style-context';
import type { Radius } from '#ui/core/tokens/layout';
import type { ControlPart } from '#ui/lib/press/control-part';
import { createRingParts } from '#ui/lib/focus-ring/ring-parts';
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

const nobody = () => false;

/** Whether a <FocusRing> inside has taken the ring, asked only while the ring
 *  is `lit`: a part that mounts in the dark draws the control no second time. */
function useRingParts({ lit }: Readonly<{ lit: boolean }>) {
  const [parts] = useState(createRingParts);
  const taken = useSyncExternalStore(parts.subscribe, lit ? parts.taken : nobody, nobody);
  return { claim: parts.claim, taken };
}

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
  const { claim, taken } = useRingParts({ lit: visible || lit });
  const part = useMemo<ControlPart>(
    () => ({
      visible,
      hovered: lit,
      pressed: false,
      token: ring === false ? null : ringToken,
      claim,
    }),
    [visible, lit, ring, ringToken, claim],
  );
  const showRing = ring !== false && !taken;
  useRingShapeCheck({ box, label, showRing, visible, hovered: lit });
  return { ringToken, showRing, part, corner };
}
