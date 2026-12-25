import { useT } from '@kromatv/module-sdk';
import { Dialog, Field } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { IndexerView } from './api.gen';
import { CategoriesAndPriority } from './categories-and-priority.component';
import { useIndexerActions } from './indexer-actions.hook';
import { IndexerFormActions } from './indexer-form-actions.component';
import { optionalText } from './optional-text';
import { rankingFrom, rankingOf, useRanking } from './ranking';

type FormProps = Readonly<{ indexer: IndexerView; end: (saved: boolean) => void }>;

export function TorznabIndexerForm({ indexer, end }: FormProps) {
  const t = useT();
  const fields = useTorznabFields(indexer);
  const actions = useIndexerActions(indexer, end);
  const submit = () => void actions.save(torznabBody(fields));
  return (
    <Dialog.Root open title={t('indexers.edit')} onClose={() => end(false)} width="md">
      <Dialog.Panel>
        <Field.Root label={t('indexers.name')} value={fields.name} onValueChange={fields.setName}>
          <Field.Input placeholder="Jackett - YGG" />
        </Field.Root>
        <Field.Root label={t('indexers.url')} value={fields.url} onValueChange={fields.setUrl}>
          <Field.Input placeholder="http://nas:9117/api/v2.0/indexers/xxx/results/torznab" />
          <Field.Hint>{t('indexers.urlHint')}</Field.Hint>
        </Field.Root>
        <ApiKeyField indexer={indexer} value={fields.apiKey} onChange={fields.setApiKey} />
        <CategoriesAndPriority {...fields.ranking} />
      </Dialog.Panel>
      <Dialog.Footer>
        <IndexerFormActions
          indexer={indexer}
          actions={actions}
          submit={submit}
          ready={fields.ready}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

function useTorznabFields(indexer: IndexerView) {
  const [name, setName] = useState(indexer.name);
  const [url, setUrl] = useState(indexer.url);
  const [apiKey, setApiKey] = useState('');
  const ranking = useRanking(rankingFrom(indexer));
  return {
    name,
    setName,
    url,
    setUrl,
    apiKey,
    setApiKey,
    ranking,
    ready: name.trim() !== '' && (url.trim() !== '' || indexer.kind !== 'torznab'),
  };
}

function torznabBody(fields: ReturnType<typeof useTorznabFields>) {
  return {
    name: optionalText(fields.name),
    url: optionalText(fields.url),
    apiKey: optionalText(fields.apiKey),
    ...rankingOf(fields.ranking),
  };
}

function ApiKeyField({
  indexer,
  value,
  onChange,
}: Readonly<{ indexer: IndexerView; value: string; onChange: (value: string) => void }>) {
  const t = useT();
  return (
    <Field.Root label={t('indexers.apiKey')} value={value} onValueChange={onChange}>
      <Field.Input type="password" />
      {indexer.hasApiKey ? <Field.Hint>{t('indexers.apiKeyKept')}</Field.Hint> : null}
    </Field.Root>
  );
}
