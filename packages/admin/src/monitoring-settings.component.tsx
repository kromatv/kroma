import type {
  MinAvailability,
  MonitorBody,
  MonitoredSummary,
  MonitorPreset,
} from '@kromatv/client/monitoring';
import type { RequestKind } from '@kromatv/client/requests';
import { useT } from '@kromatv/ui';
import { Box, Button, Callout, Divider, Row, Surface, Switch, useConfirm } from '@kromatv/ui/kit';
import { useState } from 'react';
import { isSpecials } from '#admin/monitoring-model';
import {
  AvailabilitySelect,
  PresetSelect,
  SettingRow,
  SpecialsSwitch,
  usePresetLabel,
} from '#admin/monitoring-options';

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
  return (
    <Surface pad="none" radius="xl" border="border" overflow="hidden">
      {kind === 'show' ? (
        <ShowSettings monitored={monitored} {...rest} />
      ) : (
        <MovieSettings monitored={monitored} {...rest} />
      )}
    </Surface>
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

function PresetApply({ specials, busy, onMonitor }: Readonly<PresetProps>) {
  const t = useT();
  const { preset, setPreset, apply } = usePresetApply({ specials, onMonitor });
  return (
    <SettingRow label={t('monitoring.presetApply')} block>
      <Row gap={8} align="center" justify="flex-end" wrap>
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
    </SettingRow>
  );
}

function ShowSettings({ monitored, busy, onMonitor }: Readonly<FollowedProps>) {
  const t = useT();
  const [specials, setSpecials] = useState(monitored.seasons.some(isSpecials));
  return (
    <>
      <PresetApply specials={specials} busy={busy} onMonitor={onMonitor} />
      <Divider spacing={0} />
      <SpecialsSwitch
        checked={specials}
        onChange={setSpecials}
        hint={t('monitoring.specialsHint')}
        disabled={busy}
      />
      <Divider spacing={0} />
      <SettingRow label={t('monitoring.newSeasons')}>
        <Switch
          checked={monitored.monitorNewSeasons}
          onCheckedChange={(next) => onMonitor({ monitorNewSeasons: next })}
          label={t('monitoring.newSeasons')}
          disabled={busy}
        />
      </SettingRow>
    </>
  );
}

function MovieSettings({ monitored, busy, onMonitor }: Readonly<FollowedProps>) {
  const t = useT();
  const pick = (minAvailability: MinAvailability) => onMonitor({ minAvailability });
  return (
    <SettingRow label={t('monitoring.minAvailability')} block>
      <AvailabilitySelect value={monitored.minAvailability} onChange={pick} disabled={busy} />
    </SettingRow>
  );
}
