import type { LogsView } from '@kromatv/client/admin';
import { LogLines } from '#admin/shared/logs/log-lines.component';
import { SectionLabel } from '#admin/shared/page/section-label.component';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, Row, Surface, Text } from '@kromatv/ui/kit';
import { AdminLink } from '#admin/shared/platform/admin-platform';
import { Polled } from '#admin/shared/page/poll-status.component';

const LIMIT = 100;
const POLL_MS = 5000;

/** The last lines module `id` logged, refreshed while the page is open. */
export function ModuleLogs({ id }: Readonly<{ id: string }>) {
  const t = useT();
  const { client } = useAdminHost();
  const poll = usePoll(
    ['admin', 'logs', 'module', id],
    () => client.admin.logs({ source: id, limit: LIMIT }),
    POLL_MS,
  );

  return (
    <Box>
      <Row between align="center">
        <SectionLabel>{t('admin.modulesLogs')}</SectionLabel>
        <AdminLink to="/admin/logs" search={{ source: id }}>
          <Button
            variant="ghost"
            size="sm"
            icon="terminal-2"
            label={t('admin.modulesLogsOpenAll')}
          />
        </AdminLink>
      </Row>
      <Text variant="meta" color="textMuted" mb={12}>
        {t('admin.modulesLogsHint')}
      </Text>
      <Polled poll={poll} rows={6}>
        {(data) => <LastLines entries={data.entries} />}
      </Polled>
    </Box>
  );
}

function LastLines({ entries }: Readonly<Pick<LogsView, 'entries'>>) {
  const t = useT();
  return (
    <Surface tone="outline" pad="none" overflow="hidden">
      {entries.length === 0 ? (
        <Text variant="meta" color="textDim" px={16} py={20}>
          {t('admin.modulesLogsEmpty')}
        </Text>
      ) : (
        <LogLines entries={entries} height={320} follow />
      )}
    </Surface>
  );
}
