import type { ComponentType, ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { usePointerDriving } from '#ui/lib/input/input-source';
import type { SlidingSheetProps } from '#ui/lib/surface/sliding-sheet';
import { useTDefault } from '#ui/services/i18n';
import { MenuCards } from './menu-cards.component';
import type { MenuSurfaceProps } from './menu-entries.component';
import { useLeave } from './menu-leave.hook';
import { useMenuLevels } from './menu-levels.hook';
import { isHeader, type MenuLevel } from './menu-tree';

function BackHead({ label, onPress }: Readonly<{ label?: string; onPress: () => void }>) {
  const t = useTDefault();
  return (
    <Box row align="center" gap={8}>
      <IconButton icon="arrow-left" variant="ghost" label={t('common.back')} onPress={onPress} />
      <Text variant="h2" accessibilityRole="header">
        {label}
      </Text>
    </Box>
  );
}

function headOf({ entries }: MenuLevel): ReactNode {
  return entries
    .map((entry) =>
      entry.kind === 'face' && isHeader(entry.element) ? entry.element.props.children : null,
    )
    .find(Boolean);
}

interface MenuSurfaceSheetProps extends MenuSurfaceProps {
  sheet: ComponentType<SlidingSheetProps>;
}

/** The menu in the sheet of a phone, one level at a time on cards. */
export function MenuSurfaceSheet({ sheet: Sheet, ...surface }: Readonly<MenuSurfaceSheetProps>) {
  const { open, onDismiss } = surface;
  const pointerDriving = usePointerDriving();
  const { gone, ...leaving } = useLeave(onDismiss);
  const { level, deep, pop, rowAt } = useMenuLevels(surface, {
    presentation: 'sheet',
    ...leaving,
  });
  const { label = '', entries } = level;
  return (
    <Sheet
      open={open}
      title={label}
      header={deep ? <BackHead label={label} onPress={pop} /> : headOf(level)}
      onClose={() => onDismiss(pointerDriving() ? 'outside' : 'back')}
      onGone={gone}
    >
      <MenuCards entries={entries} rowAt={rowAt} />
    </Sheet>
  );
}
