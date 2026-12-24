import { memo, type ReactNode, type Ref, useState } from 'react';
import { Animated, Pressable } from 'react-native';
import { Veil } from '#ui/components/atoms/veil';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import { GUTTER } from '#ui/components/organisms/player/lib/metrics';
import {
  UP_NEXT_COLUMNS,
  type UpNextItem,
} from '#ui/components/organisms/player/parts/up-next-card';
import { styles, useBreakpoint } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { NO_OUTLINE } from '#ui/lib/field/field-shell';
import { FocusColumn, FocusScope, useLockFocusBehind } from '#ui/lib/focus/focus-scope.component';
import { VIRTUAL_FOCUS } from '#ui/lib/player/virtual-focus';
import { useT } from '#ui/services/i18n';
import { SheetGrid } from './sheet-grid.component';
import { SheetHeader } from './sheet-header.component';
import { SheetKeys, type SheetKeysProps } from './sheet-keys.component';
import { PEEK_HEIGHT, SHEET_FRACTION, useSheetPosition } from './sheet-position.hook';
import { type UpNextData, upNextSections } from './up-next-sections';

export type { UpNextItem } from '#ui/components/organisms/player/parts/up-next-card';
export { PEEK_HEIGHT, PEEK_TITLE_HEIGHT } from './sheet-position.hook';
export type { UpNextData } from './up-next-sections';

export interface UpNextSheetProps {
  data: UpNextData;
  open: boolean;
  revealed: boolean;
  /** What the sheet keeps from the edges of the stage. Defaults to the gutter of
   *  the controls at full size. */
  gutter?: number;
  /** How much of the parked sheet shows. Defaults to `PEEK_HEIGHT`. */
  peek?: number;
  onOpen: () => void;
  onClose: () => void;
  onPlay: (item: UpNextItem) => void;
  ref?: Ref<PanelHandle>;
}

const SCRIM = 'linear-gradient(180deg, rgba(0,0,0,0.1), rgba(0,0,0,0.55) 45%)';

const SHEET_FILL =
  'linear-gradient(180deg, transparent, rgba(10,10,12,0.55) 12%, rgba(10,10,12,0.97) 30%)';

const sDefinition = styles({
  scrimBox: { fill: true, z: 43 },
  scrimOn: { opacity: 1, pointerEvents: 'auto' },
  scrimOff: { opacity: 0, pointerEvents: 'none' },
  sheetBox: {
    absolute: true,
    start: 0,
    end: 0,
    bottom: 0,
    h: `${SHEET_FRACTION * 100}%`,
    z: 45,
    overflow: 'hidden',
  },
  peek: { fill: true, z: 2 },
  fill: { flex: true, minH: 0 },
});

function useSections(data: UpNextData) {
  const columns = useBreakpoint() === 'base' ? 1 : UP_NEXT_COLUMNS;
  return upNextSections(data, columns);
}

/** One sliding sheet with two positions: parked as a non-focusable peek, or
 * risen over a scrim into a scrollable grid the D-pad walks as one flat list. */
function UpNextSheetBase({ ref, ...props }: Readonly<UpNextSheetProps>) {
  const { open, gutter = GUTTER, peek = PEEK_HEIGHT, onOpen, onClose } = props;
  const s = useStyles(sDefinition);
  const { live, slide, onLayout, onHover } = useSheetPosition({ open, peek });
  const [rowWidth, setRowWidth] = useState(0);
  // Called out here so it locks the scope the sheet sits IN, not the one it opens.
  useLockFocusBehind(open);

  const sections = useSections(props.data);
  if (!open && !live && !(props.revealed && sections.length > 0)) {
    return null;
  }

  return (
    <>
      <Scrim open={open} onClose={onClose} />
      <Animated.View onLayout={onLayout} style={[s.sheetBox, slide]}>
        <Veil ramp={SHEET_FILL} />
        <SheetScope handle={ref} open={live} gutter={gutter} onOpen={onOpen} onClose={onClose}>
          <SheetGrid
            sections={sections}
            live={live}
            gutter={gutter}
            rowWidth={rowWidth}
            onRowWidth={setRowWidth}
            onPlay={props.onPlay}
          />
        </SheetScope>
        {live ? null : <PeekTarget onOpen={onOpen} onHover={onHover} />}
      </Animated.View>
    </>
  );
}

// Memoized so the parked sheet skips the chrome's ~4 Hz playback re-renders.
export const UpNextSheet = memo(UpNextSheetBase);

function Scrim({ open, onClose }: Readonly<{ open: boolean; onClose: () => void }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Pressable
      {...VIRTUAL_FOCUS}
      onPress={onClose}
      accessibilityRole="button"
      accessibilityLabel={t('player.back')}
      style={[s.scrimBox, NO_OUTLINE, open ? s.scrimOn : s.scrimOff]}
    >
      <Veil ramp={SCRIM} />
    </Pressable>
  );
}

interface PeekTargetProps {
  onOpen: () => void;
  onHover: (hovered: boolean) => void;
}

function PeekTarget({ onOpen, onHover }: Readonly<PeekTargetProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Pressable
      {...VIRTUAL_FOCUS}
      onPress={onOpen}
      onHoverIn={() => onHover(true)}
      onHoverOut={() => onHover(false)}
      accessibilityRole="button"
      accessibilityLabel={t('player.upNextTitle')}
      style={[s.peek, NO_OUTLINE]}
    />
  );
}

interface SheetScopeProps extends SheetKeysProps {
  gutter: number;
  onOpen: () => void;
  children: ReactNode;
}

/** The sheet's own navigator, with its keys and its title over the grid.
 *
 * Mounted whether the sheet is open or parked: swapping it in on open would
 * remount everything under it, and every card's artwork would be downloaded
 * again. `entryKey` re-decides where focus opens as the sheet rises. No bridge:
 * the screen's own is already listening, and a second would fire every press
 * twice. */
function SheetScope({ gutter, onOpen, children, ...keys }: Readonly<SheetScopeProps>) {
  const { open, onClose } = keys;
  const s = useStyles(sDefinition);
  return (
    <FocusScope bridge={false} active={open} entryKey={open ? 'open' : 'parked'}>
      <FocusColumn style={s.fill}>
        <SheetKeys {...keys} />
        <SheetHeader open={open} gutter={gutter} onToggle={open ? onClose : onOpen} />
        {children}
      </FocusColumn>
    </FocusScope>
  );
}
