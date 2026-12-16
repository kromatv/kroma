import { Box, Chip, Icon, type IconName } from '@kromatv/ui/kit';
import { useRef, useState } from 'react';
import type { View } from 'react-native';
import {
  measureAnchor,
  type PopoverAnchor,
  type PopoverItem,
  PopoverMenu,
} from './popover-menu.component';

export interface MenuChipProps {
  label: string;
  items: PopoverItem[];
  icon?: IconName;
  active?: boolean;
}

/** A filter chip that names the current pick and opens `items` in a menu from
 *  where it sits, its chevron saying so. */
export function MenuChip({ label, items, icon, active = false }: Readonly<MenuChipProps>) {
  const button = useRef<View>(null);
  const [anchor, setAnchor] = useState<PopoverAnchor | null>(null);

  return (
    <>
      <Box ref={button}>
        <Chip
          icon={icon}
          active={active}
          label={label}
          onPress={() => measureAnchor(button.current, setAnchor)}
        >
          <Icon
            name="chevron-down"
            size={14}
            thickness={2}
            color={active ? 'accentInk' : 'textMuted'}
          />
        </Chip>
      </Box>
      <PopoverMenu
        visible={anchor !== null}
        anchor={anchor}
        onClose={() => setAnchor(null)}
        items={items}
      />
    </>
  );
}
