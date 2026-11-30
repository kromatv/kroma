import { useT } from '@kromatv/module-sdk';
import {
  Button,
  Dialog,
  Field,
  ringRoomBlock,
  ringRoomInline,
  Select,
  Text,
} from '@kromatv/ui/kit';
import { type CSSProperties, Suspense, useState } from 'react';
import {
  type IndexerDefinitionDetailView,
  type IndexerView,
  type SaveIndexerBody,
  useAddIndexer,
  useDefinition,
  useRemoveIndexer,
  useUpdateIndexer,
} from './api.gen';
import { CategoriesAndPriority } from './categories-and-priority.component';
import { parseCats } from './parse-cats';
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
  const actions = useActions(indexer, end);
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
      {actions.error ? (
        <Text variant="meta" color="dangerHover">
          {actions.error}
        </Text>
      ) : null}
      <FormActions indexer={indexer} actions={actions} submit={submit} ready={fields.ready} />
    </Dialog.Root>
  );
}

function useFields(detail: IndexerDefinitionDetailView, indexer: IndexerView | null) {
  const start = startingFrom(detail, indexer);
  const [settings, setSettings] = useState(() => defaultsOf(detail));
  const [baseUrl, setBaseUrl] = useState(start.baseUrl);
  const [cats, setCats] = useState(start.cats);
  const [priority, setPriority] = useState(start.priority);
  return {
    settings,
    setSetting: (name: string, value: string) => setSettings((s) => ({ ...s, [name]: value })),
    baseUrl,
    setBaseUrl,
    ranking: { cats, onCatsChange: setCats, priority, onPriorityChange: setPriority },
    kept: start.kept,
    ready: baseUrl.trim() !== '',
    body: bodyOf({ baseUrl, cats, priority, settings }),
  };
}

function startingFrom(detail: IndexerDefinitionDetailView, indexer: IndexerView | null) {
  if (!indexer) {
    return { baseUrl: detail.links[0] ?? '', cats: '2000, 5000', priority: '0', kept: [] };
  }
  return {
    baseUrl: indexer.url,
    cats: indexer.categories.join(', '),
    priority: String(indexer.priority),
    kept: indexer.configuredSettings,
  };
}

function bodyOf(form: {
  baseUrl: string;
  cats: string;
  priority: string;
  settings: Record<string, string>;
}): SaveIndexerBody {
  return {
    url: form.baseUrl.trim() || null,
    categories: parseCats(form.cats),
    priority: Number.parseInt(form.priority, 10) || 0,
    kind: 'builtin',
    settings: form.settings,
  };
}

function defaultsOf(detail: IndexerDefinitionDetailView): Record<string, string> {
  const seed: Record<string, string> = {};
  for (const s of detail.settings) {
    if (s.kind.startsWith('info')) {
      continue;
    }
    seed[s.name] = s.default ?? (s.kind === 'checkbox' ? 'false' : '');
  }
  return seed;
}

function useActions(indexer: IndexerView | null, end: End) {
  const add = useAddIndexer();
  const update = useUpdateIndexer();
  const remove = useRemoveIndexer();
  const settle = (answered: unknown) => {
    if (answered) {
      end(true);
    }
  };
  return {
    save: async (body: SaveIndexerBody) =>
      settle(indexer ? await update.run({ id: indexer.id, ...body }) : await add.run(body)),
    remove: async (id: string) => settle(await remove.run({ id })),
    cancel: () => end(false),
    busy: add.busy || update.busy || remove.busy,
    error: add.error ?? update.error ?? remove.error,
  };
}

type ActionsProps = Readonly<{
  indexer: IndexerView | null;
  actions: ReturnType<typeof useActions>;
  submit: () => void;
  ready: boolean;
}>;

function FormActions({ indexer, actions, submit, ready }: ActionsProps) {
  const t = useT();
  return (
    <Dialog.Actions
      onCancel={actions.cancel}
      cancelLabel={t('common.cancel')}
      onConfirm={submit}
      confirmLabel={actions.busy ? t('common.saving') : t('common.save')}
      busy={actions.busy}
      disabled={!ready}
    >
      {indexer ? (
        <Button
          variant="dangerGhost"
          size="sm"
          label={t('indexers.delete')}
          onPress={() => void actions.remove(indexer.id)}
          disabled={actions.busy}
        />
      ) : null}
    </Dialog.Actions>
  );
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
