import type { MonitorPreset } from '@kromatv/client/monitoring';
import type { Translate } from '@kromatv/i18n';
import { useFormat, useT } from '@kromatv/ui';
import { Box, SelectionBar, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { PresetSelect } from '#admin/features/monitoring/monitoring-options';

interface BulkBarProps {
  count: number;
  matching: number;
  everything: boolean;
  shows: boolean;
  busy: boolean;
  onFollow: (preset: MonitorPreset | undefined) => void;
  onUnfollow: () => void;
  onSelectAll: () => void;
  onClear: () => void;
}

interface ActionsPart extends Pick<BulkBarProps, 'shows' | 'busy' | 'onFollow' | 'onUnfollow'> {
  t: Translate;
  preset: MonitorPreset | null;
  onPreset: (next: MonitorPreset) => void;
}

interface PresetFieldProps {
  value: MonitorPreset | null;
  onChange: (next: MonitorPreset) => void;
  disabled: boolean;
}

const s = styles({ preset: { w: 190, '@md': { w: 230 } } });

function PresetField({ value, onChange, disabled }: Readonly<PresetFieldProps>) {
  return (
    <Box style={s.preset}>
      <PresetSelect value={value} onChange={onChange} disabled={disabled} />
    </Box>
  );
}

function actionsPart({ t, shows, busy, preset, onPreset, onFollow, onUnfollow }: ActionsPart) {
  return (
    <SelectionBar.Actions label={t('monitoring.bulkMore')}>
      {shows ? <PresetField value={preset} onChange={onPreset} disabled={busy} /> : null}
      <SelectionBar.Item
        icon="radar"
        tone="accent"
        label={t('monitoring.bulkFollow')}
        loading={busy}
        onPress={() => onFollow(preset ?? undefined)}
      />
      <SelectionBar.Item
        icon="radar-off"
        tone="danger"
        label={t('monitoring.bulkUnfollow')}
        disabled={busy}
        onPress={onUnfollow}
      />
    </SelectionBar.Actions>
  );
}

export function BulkBar({
  count,
  matching,
  everything,
  onSelectAll,
  ...acts
}: Readonly<BulkBarProps>) {
  const t = useT();
  const fmt = useFormat();
  const [preset, setPreset] = useState<MonitorPreset | null>(null);
  return (
    <SelectionBar.Root count={count} onClear={acts.onClear} label={t('monitoring.bulkLabel')}>
      <SelectionBar.Clear label={t('monitoring.bulkClear')} />
      <SelectionBar.Status>
        {t('monitoring.bulkPicked', { count, amount: fmt.decimal(count, 0) })}
      </SelectionBar.Status>
      {everything ? null : (
        <SelectionBar.SelectAll
          label={t('monitoring.bulkSelectAll', {
            count: matching,
            amount: fmt.decimal(matching, 0),
          })}
          onPress={onSelectAll}
        />
      )}
      {actionsPart({ t, preset, onPreset: setPreset, ...acts })}
    </SelectionBar.Root>
  );
}
