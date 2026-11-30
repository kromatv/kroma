import { useT } from '@kromatv/module-sdk';
import { Button, Dialog, Field, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type IndexerView, useRemoveIndexer, useUpdateIndexer } from './api.gen';
import { CategoriesAndPriority } from './categories-and-priority.component';
import { parseCats } from './parse-cats';

export function TorznabIndexerForm({
  indexer,
  end,
}: Readonly<{
  indexer: IndexerView;
  end: (saved: boolean) => void;
}>) {
  const t = useT();
  const update = useUpdateIndexer();
  const remove = useRemoveIndexer();
  const [name, setName] = useState(indexer.name);
  const [url, setUrl] = useState(indexer.url);
  const [apiKey, setApiKey] = useState('');
  const [cats, setCats] = useState(indexer.categories.join(', '));
  const [priority, setPriority] = useState(String(indexer.priority));
  const busy = update.busy || remove.busy;
  const error = update.error ?? remove.error;

  const save = async () => {
    const saved = await update.run({
      id: indexer.id,
      name: name.trim() || null,
      url: url.trim() || null,
      apiKey: apiKey.trim() || null,
      categories: parseCats(cats),
      priority: Number.parseInt(priority, 10) || 0,
    });
    if (saved) {
      end(true);
    }
  };

  const removeIndexer = async () => {
    if (await remove.run({ id: indexer.id })) {
      end(true);
    }
  };

  return (
    <Dialog.Root open title={t('indexers.edit')} onClose={() => end(false)} width="md">
      <Field.Root label={t('indexers.name')} value={name} onValueChange={setName}>
        <Field.Input placeholder="Jackett - YGG" />
      </Field.Root>
      <Field.Root label={t('indexers.url')} value={url} onValueChange={setUrl}>
        <Field.Input placeholder="http://nas:9117/api/v2.0/indexers/xxx/results/torznab" />
        <Field.Hint>{t('indexers.urlHint')}</Field.Hint>
      </Field.Root>
      <Field.Root label={t('indexers.apiKey')} value={apiKey} onValueChange={setApiKey}>
        <Field.Input type="password" />
        {indexer.hasApiKey ? <Field.Hint>{t('indexers.apiKeyKept')}</Field.Hint> : null}
      </Field.Root>
      <CategoriesAndPriority
        cats={cats}
        onCatsChange={setCats}
        priority={priority}
        onPriorityChange={setPriority}
      />
      {error ? (
        <Text variant="meta" color="dangerHover">
          {error}
        </Text>
      ) : null}
      <Dialog.Actions
        onCancel={() => end(false)}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void save()}
        confirmLabel={busy ? t('common.saving') : t('common.save')}
        busy={busy}
        disabled={!name.trim() || !url.trim()}
      >
        <Button
          variant="dangerGhost"
          size="sm"
          label={t('indexers.delete')}
          onPress={() => void removeIndexer()}
          disabled={busy}
        />
      </Dialog.Actions>
    </Dialog.Root>
  );
}
