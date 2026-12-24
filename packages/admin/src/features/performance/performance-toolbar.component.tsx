import type { PerfOverview, PerfWindow } from '@kromatv/client/performance';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { useAdminHost, useCap } from '@kromatv/module-sdk';
import { Box, Row, Switch, Text, useBreakpoint } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { PERF_WINDOWS } from '#admin/features/performance/performance-tabs';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { ChoiceBar } from '#admin/shared/console/choice-bar.component';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { ConsoleToolbar } from '#admin/shared/console/console-toolbar.component';
import { type PageAction, PageActions } from '#admin/shared/console/page-actions.component';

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
  tabs: ReactNode;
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
      segmentsFrom="lg"
    />
  );
}

/** The period, the measuring switch and the export, on one line at every
 *  width: the period as a select until the line has room for every one, and
 *  behind the filter button with the switch on a phone, where `tabs` take the
 *  start of the line. */
export function PerfToolbar({
  overview,
  window,
  onWindow,
  onSwitched,
  tabs,
}: Readonly<ToolbarProps>) {
  const t = useT();
  const first = PERF_WINDOWS[0];
  const exporting = useExport(window);
  const phone = useBreakpoint() === 'base';
  return (
    <Box mt={20} mb={16}>
      <ConsoleToolbar
        oneLine
        search={phone ? tabs : undefined}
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
