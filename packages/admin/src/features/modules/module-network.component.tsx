import { FlowTable } from '#admin/shared/network/network-flow-table.component';
import { NetworkDestinations } from '#admin/shared/network/network-destinations.component';
import { SectionLabel } from '#admin/shared/page/section-label.component';
import { UNDECLARED_RULE } from '@kromatv/client/network';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Callout, Text } from '@kromatv/ui/kit';

const RECENT = 20;
const POLL_MS = 10000;
const RULES_POLL_MS = 60000;

/** What module `id` reached, and what it tried to reach without declaring it. */
export function ModuleNetwork({ id }: Readonly<{ id: string }>) {
  const t = useT();
  const { client } = useAdminHost();
  const { data } = usePoll(
    ['admin', 'network', 'flows', 'module', id],
    () => client.network.flows({ caller: id, limit: RECENT }),
    POLL_MS,
  );
  const { data: rules } = usePoll(
    ['admin', 'network', 'rules'],
    () => client.network.rules(),
    RULES_POLL_MS,
  );
  const flows = data?.flows ?? [];
  const undeclared = flows.filter((flow) => flow.rule === UNDECLARED_RULE).length;

  return (
    <Box gap={12}>
      <SectionLabel>{t('admin.modulesNetwork')}</SectionLabel>
      <Text variant="meta" color="textMuted">
        {t('admin.modulesNetworkHint')}
      </Text>
      {undeclared > 0 ? (
        <Callout.Root tone="danger">
          <Callout.Title>
            {t('admin.modulesNetworkUndeclared', { count: undeclared })}
          </Callout.Title>
        </Callout.Root>
      ) : null}
      <NetworkDestinations caller={id} />
      <Text variant="label" mt={8}>
        {t('admin.modulesNetworkRecent')}
      </Text>
      {flows.length === 0 ? (
        <Text variant="meta" color="textDim">
          {t('admin.modulesNetworkRecentEmpty')}
        </Text>
      ) : (
        <FlowTable flows={flows} rules={rules?.rules ?? []} />
      )}
    </Box>
  );
}
