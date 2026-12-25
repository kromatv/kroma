import { partContext } from '#ui/lib/parts/part-context';

type NavPillSize = 'sm' | 'tv';

/** Which items show their label. Left unset it is the size's own policy: every
 *  label at `tv`, the active item's at `sm`. */
type NavPillLabels = 'all' | 'active' | 'none';

type NavPillTone = 'accent' | 'neutral';

type NavPillOrientation = 'horizontal' | 'vertical';

// Measured whole: `onLayout` reports the content box, while an absolute child is placed against
// the padding box.
interface LensRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SlideTarget {
  label: string;
  rect: () => LensRect | null;
  select: () => void;
}

interface NavPillState {
  size: NavPillSize;
  labels: NavPillLabels;
  claim: (id: string, rect: LensRect) => void;
  release: (id: string) => void;
  enrol: (id: string, target: SlideTarget) => void;
  withdraw: (id: string) => void;
  hover: string | null;
}

const [NavPillContext, useNavPill] = partContext<NavPillState>('NavPill.Root');

export type {
  LensRect,
  NavPillLabels,
  NavPillOrientation,
  NavPillSize,
  NavPillState,
  NavPillTone,
  SlideTarget,
};
export { NavPillContext, useNavPill };
