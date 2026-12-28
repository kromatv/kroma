import {
  type HeldAreaProps,
  type HeldGroup,
  type HeldLine,
  type HeldLinesProps,
  type HeldMenuBackend,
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

const actionOf = ({ icon, groups, ...line }: HeldLine): HeldAction => ({
  ...line,
  symbol: systemSymbol(icon),
  groups: groups.map(sectionOf),
});

const sectionOf = ({ label = '', lines }: HeldGroup): Section => ({
  label,
  actions: lines.map(actionOf),
});

function Area({ onHold, onOpenChange, children }: Readonly<HeldAreaProps>) {
  const theme = useTheme();
  return (
    <HeldMenu
      fill={theme.colors.surface1}
      corner={radius.md}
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
