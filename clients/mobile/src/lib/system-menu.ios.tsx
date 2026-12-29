import {
  type HeldAreaProps,
  type HeldGroup,
  type HeldLift,
  type HeldLine,
  type HeldLinesProps,
  type HeldMenuBackend,
  useGround,
  useTheme,
} from '@kromatv/ui/kit';
import { radius } from '#mobile/lib/theme';
import {
  type HeldAction,
  HeldMenu,
  HeldMenuItems,
  type HeldGroup as Section,
} from '../../modules/held-menu';
import { systemSymbol } from './system-symbols';

const LIFT_STARTS_MS = 150;
const PAGE_RIM = 8;

const actionOf = ({ icon, groups, ...line }: HeldLine): HeldAction => ({
  ...line,
  symbol: systemSymbol(icon),
  groups: groups.map(sectionOf),
});

const sectionOf = ({ label = '', row, lines }: HeldGroup): Section => ({
  label,
  row,
  actions: lines.map(actionOf),
});

function usePlate(lift: HeldLift) {
  const { colors } = useTheme();
  const plates = {
    card: { fill: colors.surface1, corner: radius.md, rim: 0 },
    page: { fill: colors.bg, corner: radius.sm + PAGE_RIM, rim: PAGE_RIM },
    bare: { corner: 0, rim: 0 },
  };
  return plates[lift];
}

function Area({ lift, onHold, onOpenChange, children }: Readonly<HeldAreaProps>) {
  return (
    <HeldMenu
      {...usePlate(lift)}
      dark={useGround() === 'dark'}
      onHold={onHold}
      onOpenChange={({ nativeEvent }) => onOpenChange(nativeEvent.open)}
    >
      {children}
    </HeldMenu>
  );
}

function Lines({ groups, onPick }: Readonly<HeldLinesProps>) {
  return (
    <HeldMenuItems
      groups={groups.map(sectionOf)}
      onPick={({ nativeEvent }) => onPick(nativeEvent.id)}
    />
  );
}

/** iOS's own context menu: it lifts the row, plays its haptic and lists the
 *  menu's lines, their glyphs in SF Symbols. */
export const systemMenu: HeldMenuBackend = { Area, Lines, delay: LIFT_STARTS_MS };
