import { ModuleFailed, useT } from '@kromatv/module-sdk';
import { Button, EmptyState, Grid, Section, TableSkeleton } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { DownloadClientCard } from './download-client-card.component';
import { DownloadClientModal } from './download-client-modals.component';
import { useClientTests } from './use-client-tests.hook';
import { useDownloadClients } from './use-download-clients.hook';

/** The download clients of the server: one card each, with its switch, its
 *  connection test and its editor. */
export function DownloadClientsSection() {
  const t = useT();
  const { clients, canAdd, add, ...changes } = useDownloadClients();
  const addButton = canAdd ? (
    <Button
      variant="glass"
      size="sm"
      icon="plus"
      label={t('dlclients.add')}
      onPress={() => void add()}
    />
  ) : null;
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('dlclients.sectionTitle')}</Section.Title>
        {addButton ? <Section.Actions>{addButton}</Section.Actions> : null}
      </Section.Header>
      {clients ? <ClientCards clients={clients} {...changes} /> : <Unread {...changes} />}
      {clients?.length === 0 ? <NoClient action={addButton} /> : null}
      <DownloadClientModal />
    </Section.Root>
  );
}

type ClientList = ReturnType<typeof useDownloadClients>;

function Unread({
  failed,
  error,
  reload,
}: Readonly<Pick<ClientList, 'failed' | 'error' | 'reload'>>) {
  return failed ? (
    <ModuleFailed error={error} retry={() => void reload()} />
  ) : (
    <TableSkeleton rows={3} />
  );
}

interface ClientCardsProps extends Pick<ClientList, 'edit' | 'change'> {
  clients: NonNullable<ClientList['clients']>;
}

function ClientCards({ clients, edit, change }: Readonly<ClientCardsProps>) {
  const { tests, test } = useClientTests();
  return (
    <Grid min={360} gap={16}>
      {clients.map((client) => (
        <DownloadClientCard
          key={client.id}
          client={client}
          test={tests[client.id]}
          onToggle={(enabled) => void change(client.id, { enabled })}
          onTest={() => void test(client.id)}
          onEdit={client.builtin ? undefined : () => void edit(client)}
        />
      ))}
    </Grid>
  );
}

function NoClient({ action }: Readonly<{ action: ReactNode }>) {
  const t = useT();
  return (
    <EmptyState.Root size="sm" icon="server">
      <EmptyState.Title>{t('dlclients.empty')}</EmptyState.Title>
      {action ? <EmptyState.Actions>{action}</EmptyState.Actions> : null}
    </EmptyState.Root>
  );
}
