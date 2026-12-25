import type {
  MinAvailability,
  MonitorBody,
  MonitoredSummary,
  MonitorPreset,
} from '@kromatv/client/monitoring';
import type { RequestKind } from '@kromatv/client/requests';
import { SettingLine } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Callout,
  ListRow,
  Row,
  Switch,
  Text,
  useConfirm,
  useControlMetrics,
  styles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { isSpecials } from '#admin/features/monitoring/monitoring-model';
import {
  AvailabilitySelect,
  PresetSelect,
  SpecialsSwitch,
  usePresetLabel,
} from '#admin/features/monitoring/monitoring-options';

interface FollowedProps {
  monitored: MonitoredSummary;
  busy: boolean;
  onMonitor: (body: MonitorBody) => void;
}

interface SettingsProps extends Omit<FollowedProps, 'monitored'> {
  kind: RequestKind;
  monitored: MonitoredSummary | null;
}

function NotFollowed({ busy, onMonitor }: Readonly<Omit<FollowedProps, 'monitored'>>) {
  const t = useT();
  return (
    <Callout.Root tone="accent" icon="radar-off">
      <Callout.Title>{t('monitoring.notMonitored')}</Callout.Title>
      <Callout.Actions>
        <Button
          size="sm"
          icon="radar"
          label={t('monitoring.follow')}
          onPress={() => onMonitor({})}
          loading={busy}
        />
      </Callout.Actions>
    </Callout.Root>
  );
}

export function MonitoringSettings({ kind, monitored, ...rest }: Readonly<SettingsProps>) {
  if (!monitored) {
    return <NotFollowed {...rest} />;
  }
  return kind === 'show' ? (
    <ShowSettings monitored={monitored} {...rest} />
  ) : (
    <MovieSettings monitored={monitored} {...rest} />
  );
}

interface PresetProps {
  specials: boolean;
  busy: boolean;
  onMonitor: (body: MonitorBody) => void;
}

function usePresetApply({ specials, onMonitor }: Pick<PresetProps, 'specials' | 'onMonitor'>) {
  const t = useT();
  const confirm = useConfirm();
  const presetLabel = usePresetLabel();
  const [preset, setPreset] = useState<MonitorPreset | null>(null);
  const apply = async () => {
    if (!preset) {
      return;
    }
    const ok = await confirm({
      title: t('monitoring.applyConfirm', { preset: presetLabel(preset) }),
      message: t('monitoring.applyConfirmHint'),
      confirmLabel: t('monitoring.apply'),
      cancelLabel: t('common.cancel'),
    });
    if (ok) {
      onMonitor({ preset, monitorSpecials: specials });
    }
  };
  return { preset, setPreset, apply };
}

const s = styles({
  preset: {
    align: 'stretch',
    justify: 'space-between',
    gap: 10,
    '@md': { row: true, align: 'center', gap: 20 },
  },
});

function PresetApply({ specials, busy, onMonitor }: Readonly<PresetProps>) {
  const t = useT();
  const { preset, setPreset, apply } = usePresetApply({ specials, onMonitor });
  const metrics = useControlMetrics();
  return (
    <Box px={metrics.px} py={metrics.py} style={s.preset}>
      <Text variant="label">{t('monitoring.presetApply')}</Text>
      <Row gap={8} align="center" justify="flex-end">
        <Box flex minW={160} maxW={230}>
          <PresetSelect value={preset} onChange={setPreset} disabled={busy} />
        </Box>
        <Button
          variant="glass"
          size="sm"
          label={t('monitoring.apply')}
          onPress={() => void apply()}
          loading={busy}
          disabled={preset === null}
        />
      </Row>
    </Box>
  );
}

function ShowSettings({ monitored, busy, onMonitor }: Readonly<FollowedProps>) {
  const t = useT();
  const [specials, setSpecials] = useState(monitored.seasons.some(isSpecials));
  return (
    <ListRow.Group>
      <PresetApply specials={specials} busy={busy} onMonitor={onMonitor} />
      <SpecialsSwitch
        checked={specials}
        onChange={setSpecials}
        hint={t('monitoring.specialsHint')}
        disabled={busy}
      />
      <SettingLine label={t('monitoring.newSeasons')}>
        <Switch
          checked={monitored.monitorNewSeasons}
          onCheckedChange={(next) => onMonitor({ monitorNewSeasons: next })}
          label={t('monitoring.newSeasons')}
          disabled={busy}
        />
      </SettingLine>
    </ListRow.Group>
  );
}

function MovieSettings({ monitored, busy, onMonitor }: Readonly<FollowedProps>) {
  const t = useT();
  const pick = (minAvailability: MinAvailability) => onMonitor({ minAvailability });
  return (
    <ListRow.Group>
      <SettingLine label={t('monitoring.minAvailability')}>
        <AvailabilitySelect value={monitored.minAvailability} onChange={pick} disabled={busy} />
      </SettingLine>
    </ListRow.Group>
  );
}
