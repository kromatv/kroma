import type { PerfOverview, PerfWindow } from '@kromatv/client/performance';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { useAdminHost, useCap } from '@kromatv/module-sdk';
import { Box, Button, Row, Spacer, Switch, Text, useBreakpoint } from '@kromatv/ui/kit';
import { useState } from 'react';
import { PERF_WINDOWS } from '#admin/performance-tabs';
import { useAdminPlatform } from '#admin/admin-platform';
import { ChoiceBar } from '#admin/choice-bar.component';
import { ConsoleFilters } from '#admin/console-filters.component';
import { ConsoleToolbar } from '#admin/console-toolbar.component';
import { type PageAction, PageActions } from '#admin/page-actions.component';

const WINDOW_LABEL: Readonly<Record<PerfWindow, MessageKey>> = {
  '1h': 'perf.window1h',
  '24h': 'perf.window24h',
  '7d': 'perf.window7d',
  '30d': 'perf.window30d',
};

function useExport(window: PerfWindow): PageAction {
  const t = useT();
  const { client } = useAdminHost();
  const { saveFile } = useAdminPlatform();
  const [busy, setBusy] = useState(false);
  const save = () => {
    setBusy(true);
    void client.performance
      .export(window)
      .then((blob) => saveFile(blob, `kroma-performance-${window}.jsonl`))
      .catch(() => {})
      .finally(() => setBusy(false));
  };
  return { label: t('perf.exportJsonl'), icon: 'download', onPress: save, loading: busy };
}

function ExportButton({ window }: Readonly<{ window: PerfWindow }>) {
  const action = useExport(window);
  return (
    <Button
      variant="glass"
      size="sm"
      icon={action.icon}
      label={action.label}
      onPress={action.onPress}
      loading={action.loading}
    />
  );
}

function MeasuringSwitch({
  overview,
  onSwitched,
}: Readonly<{ overview: PerfOverview; onSwitched: () => void }>) {
  const t = useT();
  const { client } = useAdminHost();
  const canSwitch = useCap('settings.manage') && overview.switchable;
  const flip = ({ enabled }: { enabled: boolean }) => {
    void client.performance.setEnabled(enabled).then(onSwitched);
  };
  return (
    <Row gap={8}>
      <Text variant="meta" color="textMuted">
        {t('perf.enabled')}
      </Text>
      <Switch
        checked={overview.enabled}
        onCheckedChange={(on) => flip({ enabled: on })}
        disabled={!canSwitch}
        label={t('perf.enabled')}
      />
    </Row>
  );
}

interface ToolbarProps {
  overview: PerfOverview | null;
  window: PerfWindow;
  onWindow: (next: PerfWindow) => void;
  onSwitched: () => void;
}

function WindowChoice({ window, onWindow }: Readonly<Pick<ToolbarProps, 'window' | 'onWindow'>>) {
  const t = useT();
  return (
    <ChoiceBar
      label={t('perf.window')}
      value={window}
      options={PERF_WINDOWS}
      labels={WINDOW_LABEL}
      onChange={onWindow}
    />
  );
}

function CompactPerfToolbar({ overview, window, onWindow, onSwitched }: Readonly<ToolbarProps>) {
  const t = useT();
  const first = PERF_WINDOWS[0];
  const exporting = useExport(window);
  return (
    <Box mt={8} mb={16}>
      <ConsoleToolbar
        filters={
          <ConsoleFilters.Root active={Number(window !== first)} onReset={() => onWindow(first)}>
            <ConsoleFilters.Item label={t('perf.window')}>
              <WindowChoice window={window} onWindow={onWindow} />
            </ConsoleFilters.Item>
            {overview ? <MeasuringSwitch overview={overview} onSwitched={onSwitched} /> : null}
          </ConsoleFilters.Root>
        }
        actions={<PageActions more={[exporting]} />}
      />
    </Box>
  );
}

/** The period, the export, and the switch that turns measuring on or off: on
 *  one line where there is room, and behind the filter button on a phone. */
export function PerfToolbar(props: Readonly<ToolbarProps>) {
  const { overview, window, onWindow, onSwitched } = props;
  if (useBreakpoint() === 'base') {
    return <CompactPerfToolbar {...props} />;
  }
  return (
    <Row wrap gap={12} mt={8} mb={16} align="center">
      <WindowChoice window={window} onWindow={onWindow} />
      <Spacer />
      <Row gap={16} align="center">
        {overview ? <MeasuringSwitch overview={overview} onSwitched={onSwitched} /> : null}
        <ExportButton window={window} />
      </Row>
    </Row>
  );
}
