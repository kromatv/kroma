const REST = 20;
const INLINE = 16;
const DESIGN = 110;
const GAP = 10;

interface ControlsLiftInput {
  visible: boolean;
  compact: boolean;
  barHeight: number;
  bottomInset: number;
}

export function controlsLift({
  visible,
  compact,
  barHeight,
  bottomInset,
}: Readonly<ControlsLiftInput>): number {
  if (!visible) {
    return REST + bottomInset;
  }
  if (compact) {
    return INLINE + bottomInset;
  }
  return barHeight > 0 ? barHeight + GAP : DESIGN + bottomInset;
}

const CLEARANCE = { hidden: 12, compact: 42, full: 64 };

/** How far down the picture what stands at its top starts, clear of the title
 * bar while it shows. */
export function controlsTop({
  visible,
  compact,
  topInset,
}: Readonly<{ visible: boolean; compact: boolean; topInset: number }>): number {
  const shown = compact ? CLEARANCE.compact : CLEARANCE.full;
  return (visible ? shown : CLEARANCE.hidden) + topInset;
}
