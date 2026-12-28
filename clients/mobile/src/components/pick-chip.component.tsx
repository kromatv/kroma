import { Chip, type ChipProps, Icon } from '@kromatv/ui/kit';

export type PickChipProps = Pick<ChipProps, 'label' | 'icon' | 'active' | 'variant' | 'onPress'>;

/** A filter chip that names the current pick, its chevron saying that a press
 *  opens the others. */
export function PickChip(chip: Readonly<PickChipProps>) {
  return (
    <Chip {...chip}>
      <Icon
        name="chevron-down"
        size={14}
        thickness={2}
        color={chip.active ? 'accentInk' : 'textMuted'}
      />
    </Chip>
  );
}
