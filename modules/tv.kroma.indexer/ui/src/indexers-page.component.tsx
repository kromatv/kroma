// Admin "Indexeurs" page: the configured Torznab endpoints (Jackett /
// Prowlarr) as a card grid with enable toggles, live test (t=caps latency +
// TMDB id support) and an add/edit modal. Structure mirrors the libraries page.

import {
  Denied,
  type EngineChoice,
  type MessageKey,
  useAddEngine,
  useCap,
  useEnabledEngines,
  useT,
} from '@kromatv/module-sdk';
import { Box, Button, EmptyState, Grid, PageHeader, Row } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { type IndexerView, type SaveIndexerBody, useAddIndexer, useIndexers } from './api.gen';
import { BuiltinIndexerModal } from './builtin-indexer-modal.component';
import { DefinitionPickerModal } from './definition-picker-modal.component';
import { IndexerCard } from './indexer-card.component';
import { IndexerModal } from './indexer-modal.component';
import { parseCats } from './parse-cats';

export default function IndexersPage() {
  return useCap('settings.manage') ? <Indexers /> : <Denied />;
}

function Indexers() {
  const t = useT();
  const engines = useEnabledEngines('tv.kroma.indexer/engine');
  const { indexers } = useIndexers();
  const addFlow = useAddFlow(indexers);
  const addButtons = engines.length > 0 ? <AddButtons engines={engines} onAdd={addFlow} /> : null;

  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.indexersTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.indexersSub')}</PageHeader.Subtitle>
        {addButtons ? <PageHeader.Actions>{addButtons}</PageHeader.Actions> : null}
      </PageHeader.Root>

      {indexers.length === 0 ? (
        <NoIndexers hasEngines={engines.length > 0} addButtons={addButtons} />
      ) : null}

      <IndexerGrid indexers={indexers} />

      <IndexerModal />
      <DefinitionPickerModal />
      <BuiltinIndexerModal />
    </>
  );
}

function IndexerGrid({ indexers }: Readonly<{ indexers: readonly IndexerView[] }>) {
  return (
    <Box mt={24}>
      <Grid min={448} gap={16}>
        {indexers.map((ix) => (
          <IndexerCard key={ix.id} ix={ix} onEdit={() => void IndexerModal.call({ indexer: ix })} />
        ))}
      </Grid>
    </Box>
  );
}

function NoIndexers({
  hasEngines,
  addButtons,
}: Readonly<{ hasEngines: boolean; addButtons: ReactNode }>) {
  const t = useT();
  return (
    <EmptyState.Root icon="antenna">
      <EmptyState.Title>{t('indexers.emptyTitle')}</EmptyState.Title>
      <EmptyState.Hint>
        {hasEngines ? t('indexers.emptyBody') : t('indexers.noEngines')}
      </EmptyState.Hint>
      {addButtons ? <EmptyState.Actions>{addButtons}</EmptyState.Actions> : null}
    </EmptyState.Root>
  );
}

function AddButtons({
  engines,
  onAdd,
}: Readonly<{ engines: readonly EngineChoice[]; onAdd: (engine: EngineChoice) => void }>) {
  const t = useT();
  return (
    <Row gap={8}>
      {engines.map((engine) => (
        <Button
          key={engine.id}
          variant="primary"
          icon="plus"
          label={t((engine.label ?? engine.id) as MessageKey)}
          onPress={() => onAdd(engine)}
        />
      ))}
    </Row>
  );
}

function useAddFlow(indexers: readonly IndexerView[]): (engine: EngineChoice) => void {
  const openAddEngine = useEngineAddFlow();
  return (engine) => {
    if (engine.flow === 'definition') {
      void openPicker(indexers);
      return;
    }
    void openAddEngine(engine);
  };
}

async function openPicker(indexers: readonly IndexerView[]) {
  const added = indexers.flatMap((ix) => (ix.definitionId ? [ix.definitionId] : []));
  const definitionId = await DefinitionPickerModal.call({ added });
  if (definitionId) {
    await BuiltinIndexerModal.call({ definitionId, indexer: null });
  }
}

function useEngineAddFlow(): (engine: EngineChoice) => Promise<boolean> {
  const t = useT();
  const addEngine = useAddEngine();
  const add = useAddIndexer();
  return (engine) =>
    addEngine({
      engines: [engine],
      title: t('indexers.addTitle'),
      onSubmit: async (kind, values) => {
        if (!(await add.run(engineBody(kind, values)))) {
          throw new Error(`no ${kind} indexer was added`);
        }
      },
    });
}

function engineBody(kind: string, values: Readonly<Record<string, string>>): SaveIndexerBody {
  return {
    kind,
    name: values.name,
    url: values.url,
    apiKey: values.apiKey,
    categories: values.categories ? parseCats(values.categories) : null,
    enabled: true,
  };
}
