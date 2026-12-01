import { useT } from '@kromatv/module-sdk';
import { Dialog, Field, ringRoomBlock, ringRoomInline, Select, Text } from '@kromatv/ui/kit';
import { type CSSProperties, Suspense, useState } from 'react';
import { type IndexerDefinitionDetailView, type IndexerView, useDefinition } from './api.gen';
import { bodyOf, defaultsOf, startingFrom } from './builtin-indexer-values';
import { CategoriesAndPriority } from './categories-and-priority.component';
import { useIndexerActions } from './indexer-actions.hook';
import { IndexerFormActions } from './indexer-form-actions.component';
import { useRanking } from './ranking';
import { SettingFields } from './setting-fields.component';

// The fields in it are flush with the pane's edges, and the pane clips.
const SETTINGS_PANE: CSSProperties = {
  ...ringRoomBlock(),
  ...ringRoomInline(),
  maxHeight: '52vh',
  overflowY: 'auto',
};

type End = (saved: boolean) => void;

type FormProps = Readonly<{ definitionId: string; indexer: IndexerView | null; end: End }>;

/** Adds a built-in indexer from its definition's settings, or edits one. */
export function BuiltinIndexerForm(props: FormProps) {
  const t = useT();
  const loading = (
    <Dialog.Root open title={props.definitionId} onClose={() => props.end(false)} width="md">
      <Text variant="meta" color="textDim" textAlign="center" py={32}>
        {t('indexers.loading')}
      </Text>
    </Dialog.Root>
  );
  return (
    <Suspense fallback={loading}>
      <DefinitionForm {...props} />
    </Suspense>
  );
}

function DefinitionForm({ definitionId, indexer, end }: FormProps) {
  const detail = useDefinition({ id: definitionId });
  const fields = useFields(detail, indexer);
  const actions = useIndexerActions(indexer, end);
  const submit = () => void actions.save({ ...fields.body, name: detail.name, definitionId });
  return (
    <Dialog.Root open title={detail.name} onClose={() => end(false)} width="md">
      <div style={SETTINGS_PANE}>
        <BaseUrlField links={detail.links} value={fields.baseUrl} onChange={fields.setBaseUrl} />
        <SettingFields
          settings={detail.settings}
          values={fields.settings}
          kept={fields.kept}
          onChange={fields.setSetting}
        />
        <CategoriesAndPriority {...fields.ranking} />
      </div>
      <IndexerFormActions
        indexer={indexer}
        actions={actions}
        submit={submit}
        ready={fields.ready}
      />
    </Dialog.Root>
  );
}

function useFields(detail: IndexerDefinitionDetailView, indexer: IndexerView | null) {
  const start = startingFrom(detail, indexer);
  const [settings, setSettings] = useState(() => defaultsOf(detail));
  const [baseUrl, setBaseUrl] = useState(start.baseUrl);
  const ranking = useRanking(start.ranking);
  return {
    settings,
    setSetting: (name: string, value: string) => setSettings((s) => ({ ...s, [name]: value })),
    baseUrl,
    setBaseUrl,
    ranking,
    kept: start.kept,
    ready: baseUrl.trim() !== '',
    body: bodyOf({ baseUrl, ranking, settings }),
  };
}

function BaseUrlField({
  links,
  value,
  onChange,
}: Readonly<{ links: readonly string[]; value: string; onChange: (value: string) => void }>) {
  const t = useT();
  if (links.length <= 1) {
    return (
      <Field.Root label={t('indexers.baseUrl')} value={value} onValueChange={onChange} mb={16} />
    );
  }
  return (
    <Field.Root label={t('indexers.baseUrl')} mb={16}>
      <Select.Root label={t('indexers.baseUrl')} value={value} onValueChange={onChange}>
        <Select.Trigger />
        {links.map((l) => (
          <Select.Item key={l} value={l}>
            {l}
          </Select.Item>
        ))}
      </Select.Root>
    </Field.Root>
  );
}
