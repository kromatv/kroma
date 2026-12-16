// What <Rail>'s parts share: the two measurements the Root settled on, so a
// heading and a row are inset and spaced by the same numbers.

import { partContext } from '#ui/lib/parts/part-context';

type RailOrientation = 'horizontal' | 'vertical';

interface RailState {
  gap: number;
  inset: number;
  orientation: RailOrientation;
  value: number;
  report: (index: number) => void;
}

const [RailContext, useRail] = partContext<RailState>('Rail.Root');

export type { RailOrientation, RailState };
export { RailContext, useRail };
