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
import { useAddIndexer, useIndexers } from './api.gen';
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
  const openAddEngine = useEngineAddFlow();

  const openPicker = async () => {
    const added = indexers.flatMap((ix) => (ix.definitionId ? [ix.definitionId] : []));
    const definitionId = await DefinitionPickerModal.call({ added });
    if (definitionId) {
      await BuiltinIndexerModal.call({ definitionId, indexer: null });
    }
  };

  // One add-flow per enabled engine: the native Cardigann engine opens its
  // definition picker (flow "definition"); every other engine (e.g. Torznab)
  // opens the generic field form. No engines -> no add buttons.
  const addButtons =
    engines.length > 0 ? (
      <Row gap={8}>
        {engines.map((engine) => (
          <Button
            key={engine.id}
            variant="primary"
            icon="plus"
            label={t((engine.label ?? engine.id) as MessageKey)}
            onPress={() =>
              engine.flow === 'definition' ? void openPicker() : void openAddEngine(engine)
            }
          />
        ))}
      </Row>
    ) : null;

  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.indexersTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.indexersSub')}</PageHeader.Subtitle>
        {addButtons ? <PageHeader.Actions>{addButtons}</PageHeader.Actions> : null}
      </PageHeader.Root>

      {indexers.length === 0 ? (
        <EmptyState.Root icon="antenna">
          <EmptyState.Title>{t('indexers.emptyTitle')}</EmptyState.Title>
          <EmptyState.Hint>
            {engines.length === 0 ? t('indexers.noEngines') : t('indexers.emptyBody')}
          </EmptyState.Hint>
          {addButtons ? <EmptyState.Actions>{addButtons}</EmptyState.Actions> : null}
        </EmptyState.Root>
      ) : null}

      <Box mt={24}>
        <Grid min={448} gap={16}>
          {indexers.map((ix) => (
            <IndexerCard
              key={ix.id}
              ix={ix}
              onEdit={() => void IndexerModal.call({ indexer: ix })}
            />
          ))}
        </Grid>
      </Box>

      <IndexerModal />
      <DefinitionPickerModal />
      <BuiltinIndexerModal />
    </>
  );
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
        const added = await add.run({
          kind,
          name: values.name,
          url: values.url,
          apiKey: values.apiKey,
          categories: values.categories ? parseCats(values.categories) : null,
          enabled: true,
        });
        if (!added) {
          throw new Error(`no ${kind} indexer was added`);
        }
      },
    });
}
