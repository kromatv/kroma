import { Box } from '@kromatv/ui/kit';
import { PickChip, type PickChipProps } from './pick-chip.component';
import { type PopoverItem, PopoverMenu } from './popover-menu.component';
import { usePopoverMenu } from './popover-menu.hook';

export interface MenuChipProps extends Omit<PickChipProps, 'onPress'> {
  items: PopoverItem[];
}

/** A {@link PickChip} that opens `items` in a menu from where it sits. */
export function MenuChip({ items, ...chip }: Readonly<MenuChipProps>) {
  const { trigger, open, menu } = usePopoverMenu();

  return (
    <>
      <Box ref={trigger}>
        <PickChip {...chip} onPress={open} />
      </Box>
      <PopoverMenu {...menu} items={items} />
    </>
  );
}
