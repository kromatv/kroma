import { type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { RING_ROOM } from '#ui/core';
import { sortParts } from '#ui/lib/parts/parts';
import { HAND } from '#ui/lib/pointer/cursor';
import { panHandlers } from '#ui/lib/pointer/pan-gestures';
import { axisOf } from './nav-pill-axis';
import { Backdrop } from './nav-pill-backdrop.component';
import {
  NavPillContext,
  type NavPillLabels,
  type NavPillOrientation,
  type NavPillSize,
  type NavPillTone,
} from './nav-pill-context';
import { Item } from './nav-pill-item';
import { Lens } from './nav-pill-lens.component';
import { useLensOwner } from './use-lens-owner.hook';
import { useSlide } from './use-slide.hook';

// At tv the capsule's padding IS the room a focused item's ring needs, plus a
// hairline of capsule left showing outside it: an item sits this far in from the
// edge, so its ring lands INSIDE the capsule rather than being shaved off by the
// rounded clip the frost needs, or sitting exactly on the capsule's own edge,
// where two concentric lines a couple of pixels apart read as a drawing mistake.
const HAIRLINE = 6;

const BY_SIZE = {
  tv: { pad: RING_ROOM, gap: 4, labels: 'all' },
  sm: { pad: HAIRLINE, gap: 0, labels: 'active' },
} as const;

const SOLID = { bg: 'surface1/78', border: 'borderStrong' } as const;
const FROSTED = { bg: 'transparent', border: 'transparent' } as const;

interface NavPillRootProps {
  /** Names the tab strip: what the tabs are tabs OF. */
  label?: string;
  size?: NavPillSize;
  /** The lens's fill, amber by default; the item under it keeps its amber ink
   *  either way. */
  tone?: NavPillTone;
  /** Which items show their label. Container policy, not an item's: it has to
   *  be the same answer for every item or the capsule's geometry jumps as the
   *  lens travels. Defaults to the size's own. */
  labels?: NavPillLabels;
  slide?: boolean;
  /** Lays the items in a row, or in a column whose lens and slide run top to
   *  bottom, as in a bar beside the screen. A row by default. */
  orientation?: NavPillOrientation;
  /** Called with the label under the finger at each crossing, null when the slide ends. */
  onPreview?: (label: string | null) => void;
  /** A `<NavPill.Backdrop>` must be a DIRECT child to sit behind the items;
   *  every other child is an item of the capsule. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function Root({
  label,
  size = 'tv',
  tone = 'accent',
  labels,
  slide = true,
  orientation,
  onPreview,
  children,
  style,
}: Readonly<NavPillRootProps>) {
  const axis = axisOf(orientation);
  const { pad, gap, labels: policy } = BY_SIZE[size];
  // Yoga has no `order` and the capsule's fill depends on whether it wears a
  // backdrop, so the Root sorts its direct children once and publishes the size
  // and the label policy the items honour through context.
  const [backdrop, items] = sortParts(children, Backdrop);
  const { owner, claim, release } = useLensOwner();
  const { capsule, pan, over, rect, enrol, withdraw } = useSlide({ axis, owner, onPreview });
  const shown = labels ?? policy;
  const context = useMemo(
    () => ({ size, labels: shown, claim, release, enrol, withdraw, hover: over }),
    [size, shown, claim, release, enrol, withdraw, over],
  );

  return (
    <NavPillContext value={context}>
      <Box
        ref={capsule}
        {...(slide ? panHandlers(pan) : null)}
        accessibilityRole="tablist"
        accessibilityLabel={label}
        row={axis.row}
        align="center"
        self={size === 'sm' ? axis.span : undefined}
        gap={gap}
        p={pad}
        radius="pill"
        {...(backdrop.length === 0 ? SOLID : FROSTED)}
        style={[HAND, style]}
      >
        {backdrop}
        <Lens rect={rect} chase={over !== null} tone={tone} slideX={axis.slideX} />
        {items}
      </Box>
    </NavPillContext>
  );
}

/**
 * The floating section switcher: a capsule of icon and label items whose amber lens
 * travels to the current section. Shared by the TV top nav and the phone tab bar; on
 * glass it is also a slider that previews under the finger.
 *
 * ```tsx
 * <NavPill.Root size="tv">
 *   <NavPill.Item icon="home" label="Accueil" active onPress={goHome} />
 *   <NavPill.Item icon="search" label="Rechercher" onPress={goSearch} />
 * </NavPill.Root>
 *
 * <NavPill.Root size="sm" labels="none">
 *   <NavPill.Backdrop>
 *     <BlurView intensity={60} style={StyleSheet.absoluteFill} />
 *   </NavPill.Backdrop>
 *   <NavPill.Item icon="home" label="Accueil" active onPress={goHome} />
 * </NavPill.Root>
 * ```
 */
const NavPill = { Root, Item, Backdrop };

export type { NavPillIcon, NavPillItemProps } from './nav-pill-item';
export type { NavPillLabels, NavPillOrientation, NavPillRootProps, NavPillSize, NavPillTone };
export { NavPill };
