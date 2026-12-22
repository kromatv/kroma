import { Box, Chip, Icon, type IconName } from '@kromatv/ui/kit';
import { type PopoverItem, PopoverMenu } from './popover-menu.component';
import { usePopoverMenu } from './popover-menu.hook';

export interface MenuChipProps {
  label: string;
  items: PopoverItem[];
  icon?: IconName;
  active?: boolean;
}

/** A filter chip that names the current pick and opens `items` in a menu from
 *  where it sits, its chevron saying so. */
export function MenuChip({ label, items, icon, active = false }: Readonly<MenuChipProps>) {
  const { trigger, open, menu } = usePopoverMenu();

  return (
    <>
      <Box ref={trigger}>
        <Chip icon={icon} active={active} label={label} onPress={open}>
          <Icon
            name="chevron-down"
            size={14}
            thickness={2}
            color={active ? 'accentInk' : 'textMuted'}
          />
        </Chip>
      </Box>
      <PopoverMenu {...menu} items={items} />
    </>
  );
}
