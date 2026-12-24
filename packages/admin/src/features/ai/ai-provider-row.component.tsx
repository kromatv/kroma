import { useT } from '@kromatv/ui';
import { ListRow, Text } from '@kromatv/ui/kit';
import type { ProviderRow as Provider } from '#admin/features/ai/ai-config';
import { hostOf } from '#admin/features/ai/ai-provider-spec';

interface RowProps {
  row: Provider;
  isDefault: boolean;
  onOpen: () => void;
}

/** One provider of the AI settings: its name, model and host, and whether it is the default. Opens its form. */
export function ProviderRow({ row, isDefault, onOpen }: Readonly<RowProps>) {
  const t = useT();
  const about = [row.model, hostOf(row)];
  return (
    <ListRow.Root onPress={onOpen} chevron>
      <ListRow.Label>{row.name || t('admin.aiUntitledProvider')}</ListRow.Label>
      <ListRow.Hint>{about.filter(Boolean).join(' · ')}</ListRow.Hint>
      {isDefault ? (
        <ListRow.Trailing>
          <Text variant="meta" color="accentText">
            {t('admin.aiDefault')}
          </Text>
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}
