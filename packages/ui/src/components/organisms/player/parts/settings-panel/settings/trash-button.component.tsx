import type { MessageKey } from '@kromatv/i18n';
import { IconButton } from '#ui/components/atoms/icon-button';
import { useT } from '#ui/services/i18n';

interface TrashButtonProps {
  label: MessageKey;
  onPress: () => void;
}

// Pointer-only, controlled at `false`: never a platform focus target (see
// ../../lib/virtual-focus.ts).
export function TrashButton({ label, onPress }: Readonly<TrashButtonProps>) {
  const t = useT();

  return (
    <IconButton
      variant="ghost"
      diameter={36}
      icon="trash"
      glyph={16}
      radius="md"
      focused={false}
      onPress={onPress}
      label={t(label)}
    />
  );
}
