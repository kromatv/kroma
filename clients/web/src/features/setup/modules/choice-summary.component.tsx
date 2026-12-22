import { useFormat, useT } from '@kromatv/ui';
import { Icon, Row, Text } from '@kromatv/ui/kit';
import { type Offer, pickedBytes } from '#web/features/setup/module-offers';
import { useSetupPicks } from '#web/features/setup/setup-picks.component';

function SummaryLine({ icon, line }: Readonly<{ icon: 'download' | 'trash'; line: string }>) {
  return (
    <Row align="center" gap={6}>
      <Icon name={icon} size={14} color="textMuted" />
      <Text variant="meta" color="textMuted" lines={1}>
        {line}
      </Text>
    </Row>
  );
}

/** How many modules the owner chose to install, with what that downloads, and
 * how many to uninstall. It draws nothing while they chose neither. */
export function ChoiceSummary({ all }: Readonly<{ all: readonly Offer[] }>) {
  const t = useT();
  const fmt = useFormat();
  const { picked, dropped } = useSetupPicks();
  if (picked.length + dropped.length === 0) {
    return null;
  }
  const size = fmt.bytes(pickedBytes(all, picked));
  return (
    <Row align="center" gap={16} wrap>
      {picked.length > 0 ? (
        <SummaryLine
          icon="download"
          line={t('setup.modulesPicked', { count: picked.length, size })}
        />
      ) : null}
      {dropped.length > 0 ? (
        <SummaryLine icon="trash" line={t('setup.modulesDropped', { count: dropped.length })} />
      ) : null}
    </Row>
  );
}
