import type { StoreRegistryPreview } from '@kromatv/client/modules';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, Callout, Field, Row, Surface, Text, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { message } from '#admin/shared/module-api/module-api';
import type { ExtraRegistry } from '#admin/features/modules/module-registry-rows.component';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

const HTTPS = /^https:\/\/\S+$/;

interface Checked {
  url: string;
  result: StoreRegistryPreview;
}

function PreviewResult({ preview }: Readonly<{ preview: StoreRegistryPreview }>) {
  const t = useT();
  if (preview.ok) {
    return (
      <Callout.Root tone="success">
        <Callout.Title>
          {t('admin.registriesPreviewOk', { count: preview.moduleCount })}
        </Callout.Title>
        {preview.modules.length > 0 ? (
          <Callout.Detail>
            {preview.modules.map((m) => `${m.name} v${m.version}`).join(' · ')}
          </Callout.Detail>
        ) : null}
      </Callout.Root>
    );
  }
  return (
    <Callout.Root tone="danger">
      <Callout.Title>{t('admin.registriesPreviewFail')}</Callout.Title>
      {preview.error ? <Callout.Detail>{preview.error}</Callout.Detail> : null}
    </Callout.Root>
  );
}

function useRegistryDraft(onAdd: (registry: ExtraRegistry) => void) {
  const moduleApi = useModuleApi();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [checked, setChecked] = useState<Checked | null>(null);
  const check = useAsyncAction();
  const target = url.trim();
  const shown = checked?.url === target ? checked.result : null;
  const runCheck = () =>
    void check.run(async () => {
      setChecked({ url: target, result: await moduleApi.previewRegistry(target) });
    }, message);
  const add = () => {
    onAdd({ name: name.trim() || target, url: target, enabled: true });
    setName('');
    setUrl('');
    setChecked(null);
  };
  const valid = HTTPS.test(target);
  return { name, setName, url, setUrl, target, valid, shown, check, runCheck, add };
}

type Draft = ReturnType<typeof useRegistryDraft>;

function DraftFields({ draft }: Readonly<{ draft: Draft }>) {
  const t = useT();
  return (
    <Row wrap gap={8}>
      <Field.Root label={t('admin.registriesName')} hideLabel w={176}>
        <Field.Input
          icon="tag"
          value={draft.name}
          onValueChange={draft.setName}
          placeholder={t('admin.registriesName')}
        />
      </Field.Root>
      <Field.Root label="URL" hideLabel flex={1} minW={0}>
        <Field.Input
          type="url"
          icon="world"
          value={draft.url}
          onValueChange={draft.setUrl}
          placeholder="https://.../modules.json"
        />
      </Field.Root>
    </Row>
  );
}

function DraftNotes({ draft }: Readonly<{ draft: Draft }>) {
  const t = useT();
  const refused = draft.target !== '' && !draft.valid;
  return (
    <>
      {refused ? (
        <Text variant="meta" color="danger">
          {t('admin.registriesHttps')}
        </Text>
      ) : null}
      {draft.check.error ? (
        <Text variant="meta" color="danger">
          {draft.check.error}
        </Text>
      ) : null}
      {draft.shown ? <PreviewResult preview={draft.shown} /> : null}
    </>
  );
}

function DraftActions({ draft, busy }: Readonly<{ draft: Draft; busy: boolean }>) {
  const t = useT();
  const { check } = draft;
  return (
    <Row shrink={0} gap={8}>
      <Button
        variant="glass"
        size="sm"
        label={t('admin.registriesCheck')}
        onPress={draft.runCheck}
        loading={check.busy}
        disabled={!draft.valid || check.busy}
      />
      <Button
        variant="primary"
        size="sm"
        label={t('common.add')}
        onPress={draft.add}
        disabled={busy || !draft.shown?.ok}
      />
    </Row>
  );
}

const s = styles({ footer: { justify: 'space-between', gap: 8, '@md': { row: true } } });

/** Adds a registry: its URL is checked first, and the preview of what it
 *  serves, or why it could not be read, arms Add only once it read cleanly. */
export function AddRegistry({
  onAdd,
  busy,
}: Readonly<{ onAdd: (registry: ExtraRegistry) => void; busy: boolean }>) {
  const t = useT();
  const draft = useRegistryDraft(onAdd);
  return (
    <Surface elevated pad="none" radius="xl" p={16} gap={10}>
      <Text variant="label">{t('admin.registriesAdd')}</Text>
      <DraftFields draft={draft} />
      <DraftNotes draft={draft} />
      <Box style={s.footer}>
        <Text variant="meta" color="textDim" flex={1}>
          {t('admin.registriesTrustNote')}
        </Text>
        <DraftActions draft={draft} busy={busy} />
      </Box>
    </Surface>
  );
}
