import { type StyleScope, sharedStyle, useStyleScope } from '#ui/core';
import type { Radius } from '#ui/core/tokens/layout';
import { useFrostCoat } from '#ui/components/atoms/frost';
import {
  CONTROL,
  type ControlSize,
  controlRadius,
  useEntryDefaults,
} from '#ui/lib/field/field-shell';
import { useRingScope } from '#ui/lib/focus-ring/ring-scope';
import { useListGroup } from './list-group.component';
import type { RowGround } from './list-row-variants';

const memberShape = (radius: Radius, scope: StyleScope) =>
  sharedStyle(`list-row:member:${radius}`, { radius }, scope);

function useMemberShape(group: ReturnType<typeof useListGroup>, scope: StyleScope) {
  const corner = useRingScope()?.corner;
  return group === null || corner === undefined ? null : memberShape(corner, scope);
}

interface Asked {
  size?: ControlSize;
  ground?: RowGround;
}

/** The box a row draws: the size it settles on, what it is drawn on, its frost,
 *  and the corner its group hands it. A row in a group draws no surface. */
export function useRowShell({ size: asked, ground: over = 'artwork' }: Readonly<Asked>) {
  const scope = useStyleScope();
  const defaults = useEntryDefaults();
  const group = useListGroup();
  const standalone = group === null;
  const member = useMemberShape(group, scope);
  const ground: RowGround = standalone ? over : 'surface';
  const size = asked ?? group?.size ?? defaults.size;
  const metrics = CONTROL[size];
  const frost = useFrostCoat(
    { borderRadius: controlRadius(metrics, scope) },
    { on: ground === 'artwork' },
  );
  return { size, metrics, standalone, ground, member, frost };
}
