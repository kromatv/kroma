import { type ChangeDetails, defineControl, typed, useControl } from '#ui/lib/control';

const snapControl = defineControl('drawer', {
  state: { snapPoint: 0 },
  options: { snapPoints: typed<readonly number[]>([]) },
  reasons: [],
  actions: {
    step: ({ snapPoint, snapPoints }) => ({ snapPoint: nextSnap(snapPoints, snapPoint) }),
  },
});

function nextSnap(points: readonly number[], at: number): number {
  const next = points.find((point) => point > at);
  return next ?? points[0] ?? at;
}

interface SnapProps {
  snapPoints?: readonly number[];
  snapPoint?: number;
  defaultSnapPoint?: number;
  onSnapPointChange?: (next: number, details: ChangeDetails) => void;
}

/** The height a sheet with snap points rests at, and the step a
 *  `<Drawer.Handle>` takes. A sheet with fewer than two points has no step. */
function useSnap({ snapPoints = [], defaultSnapPoint, ...props }: Readonly<SnapProps>) {
  const [{ snapPoint, step }] = useControl(snapControl, {
    ...props,
    snapPoints,
    defaultSnapPoint: defaultSnapPoint ?? snapPoints[0] ?? 0,
  });
  return {
    resting: snapPoints.length > 0 ? snapPoint : undefined,
    step: snapPoints.length > 1 ? step : undefined,
  };
}

export type { SnapProps };
export { nextSnap, useSnap };
