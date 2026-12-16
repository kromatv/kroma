// The "Clients de téléchargement" section of the downloads page: one card per
// configured client with enable toggle, live connection test and the add/edit
// modal, whatever engine module answers for it.

import { apiErrorText, useAddEngine, useEnabledEngines, usePoll, useT } from '@kromatv/module-sdk';
import { Button, EmptyState, Grid, Section, TableSkeleton } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useTorrentsApi } from './api.hook';
import { clientBody } from './client-fields';
import { type ClientTestState, DownloadClientCard } from './download-client-card.component';
import { DownloadClientModal } from './download-client-modals.component';
import type { DownloadClientView } from './schemas';

export function DownloadClientsSection() {
  const addEngine = useAddEngine();
  const t = useT();
  const torrents = useTorrentsApi();
  const engines = useEnabledEngines('tv.kroma.torrents/client');
  const [tests, setTests] = useState<Record<string, ClientTestState>>({});
  const { data, reload } = usePoll(['admin', 'downloadClients'], () => torrents.clients(), 30000);
  const clients = data?.clients ?? [];

  const openAdd = async () => {
    const changed = await addEngine({
      engines,
      title: t('dlclients.addTitle'),
      onSubmit: async (kind, v) => {
        await torrents.createClient({ kind, ...clientBody(v), enabled: true, priority: null });
      },
    });
    if (changed) {
      await reload();
    }
  };
  const openEdit = async (c: DownloadClientView) => {
    if (await DownloadClientModal.call({ client: c })) {
      await reload();
    }
  };

  const toggle = (c: DownloadClientView, enabled: boolean) => {
    torrents
      .updateClient(c.id, {
        kind: null,
        name: null,
        url: null,
        username: null,
        password: null,
        settings: null,
        enabled,
        priority: null,
      })
      .then(reload)
      .catch(() => reload());
  };
  const test = (c: DownloadClientView) => {
    setTests((prev) => ({ ...prev, [c.id]: { busy: true } }));
    torrents
      .testClient(c.id)
      .then((result) => setTests((prev) => ({ ...prev, [c.id]: { result } })))
      .catch((e) =>
        setTests((prev) => ({
          ...prev,
          [c.id]: { error: apiErrorText(e, t('dlclients.testFailed')) },
        })),
      );
  };

  // One button reused by the section header and the empty state (only when an
  // external download-client engine is enabled).
  const addButton =
    engines.length > 0 ? (
      <Button
        variant="glass"
        size="sm"
        icon="plus"
        label={t('dlclients.add')}
        onPress={() => void openAdd()}
      />
    ) : null;

  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('dlclients.sectionTitle')}</Section.Title>
        {addButton ? <Section.Actions>{addButton}</Section.Actions> : null}
      </Section.Header>
      {data === null ? <TableSkeleton rows={3} /> : null}
      <Grid min={360} gap={16}>
        {clients.map((c) => (
          <DownloadClientCard
            key={c.id}
            client={c}
            test={tests[c.id]}
            onToggle={(enabled) => toggle(c, enabled)}
            onTest={() => test(c)}
            onEdit={c.builtin ? undefined : () => void openEdit(c)}
          />
        ))}
      </Grid>
      {data && clients.length === 0 ? (
        <EmptyState.Root size="sm" icon="server">
          <EmptyState.Title>{t('dlclients.empty')}</EmptyState.Title>
          {addButton ? <EmptyState.Actions>{addButton}</EmptyState.Actions> : null}
        </EmptyState.Root>
      ) : null}

      <DownloadClientModal />
    </Section.Root>
  );
}
