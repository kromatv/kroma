import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import { IconCollapse } from '#ui/components/organisms/player/parts/icons.component';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { NO_OUTLINE } from '#ui/lib/field/field-shell';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { usePointerDriving } from '#ui/lib/input/input-source';
import { useT } from '#ui/services/i18n';

const sDefinition = styles({
  sheetTitle: { font: 'display', fontWeight: '700' },
  headerRow: { row: true },
  headerBox: { flex: true, pt: { base: 16, md: 28 }, pb: { base: 4, md: 18 } },
  chevronOpen: { transform: [{ rotate: '0deg' }] },
  chevronClosed: { transform: [{ rotate: '180deg' }] },
});

interface SheetHeaderProps {
  open: boolean;
  /** What the sheet keeps from the edges of the stage, as the controls do. */
  gutter: number;
  onToggle: () => void;
}

/** The sheet's title row: the way out of an open sheet, and a pointer's way in.
 * Registered while parked so it keeps its place above the grid, since the
 * navigator fixes a node's order when it mounts. */
export function SheetHeader({ open, gutter, onToggle }: Readonly<SheetHeaderProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const title = t('player.upNextTitle');

  // Arriving here on the remote closes the sheet, so ▲ off the top row is one
  // press and not two. Only on the remote: a cursor sweeping over it must not
  // close anything, and the navigator focuses on mouse-enter.
  const pointerDriving = usePointerDriving();
  const leave = () => {
    if (!pointerDriving()) {
      onToggle();
    }
  };
  return (
    <FocusRegion style={s.headerRow}>
      <Focusable
        label={title}
        onPress={onToggle}
        onFocus={open ? leave : undefined}
        ring={false}
        focusScale={1}
        style={[s.headerBox, { paddingHorizontal: gutter }, NO_OUTLINE]}
      >
        <SheetTitle title={title} open={open} />
      </Focusable>
    </FocusRegion>
  );
}

function SheetTitle({ title, open }: Readonly<{ title: string; open: boolean }>) {
  const s = useStyles(sDefinition);
  const sized = useChromeText();
  return (
    <Box row align="center" gap={14}>
      <Text style={[s.sheetTitle, sized('sheetTitle')]}>{title}</Text>
      <Box style={open ? s.chevronOpen : s.chevronClosed}>
        <IconCollapse size={20} thickness={2.2} color="accentText" />
      </Box>
    </Box>
  );
}
