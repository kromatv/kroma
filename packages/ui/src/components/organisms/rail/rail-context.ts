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
