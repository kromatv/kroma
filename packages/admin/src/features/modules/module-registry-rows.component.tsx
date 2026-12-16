import type { StoreRegistry } from '@kromatv/client/modules';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Button, Field, IconButton, Row, Spacer, Surface, Switch, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { message } from '#admin/shared/module-api/module-api';
import { Pill } from '#admin/shared/pills/pill.component';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

/** One operator-added registry, as stored in the `moduleRegistries` setting. */
export interface ExtraRegistry {
  name: string;
  url: string;
  enabled: boolean;
}

export function StatusLine({ status }: Readonly<{ status: StoreRegistry }>) {
  const t = useT();
  if (status.skipped) {
    return (
      <Text variant="meta" color="textDim">
        {status.skipped}
      </Text>
    );
  }
  if (status.error) {
    return (
      <Text variant="meta" color="danger">
        {status.error}
      </Text>
    );
  }
  return (
    <Text variant="meta" color="textMuted">
      {t('admin.registriesModuleCount', { count: status.moduleCount })}
      {status.shadowed.length > 0 && (
        <> · {t('admin.registriesShadowed', { count: status.shadowed.length })}</>
      )}
    </Text>
  );
}

// The official slot stays first and wins an id clash, but WHERE it points is
// still editable: the long-standing escape hatch for aiming the Store at a
// mirror or a private build of the first-party catalog.
export function OfficialRow({
  status,
  onSaved,
}: Readonly<{ status: StoreRegistry; onSaved: () => void }>) {
  const moduleApi = useModuleApi();
  const t = useT();
  const [value, setValue] = useState(status.url);
  const { busy, error, run } = useAsyncAction();
  const dirty = value.trim() !== status.url;
  const save = () =>
    void run(async () => {
      await moduleApi.adminApi('/settings', {
        method: 'PUT',
        body: JSON.stringify({ moduleRegistryUrl: value.trim() }),
      });
      onSaved();
    }, message);
  return (
    <Surface elevated pad="none" radius="xl" p={16} gap={8}>
      <Row gap={8}>
        <Text variant="label">{t('admin.registriesOfficial')}</Text>
        <Pill ink="accentText" bg="accentSoft" variant="overline">
          {t('admin.registriesOfficialPinned')}
        </Pill>
      </Row>
      <Text variant="meta" color="textMuted">
        {t('admin.registriesOfficialDesc')}
      </Text>
      <Row wrap gap={8}>
        <Field.Root label="URL" hideLabel flex={1} minW={0}>
          <Field.Input
            type="url"
            icon="world"
            value={value}
            onValueChange={setValue}
            placeholder="https://.../modules.json"
          />
        </Field.Root>
        <Button
          variant="glass"
          size="sm"
          label={t('common.save')}
          onPress={save}
          loading={busy}
          disabled={!dirty}
        />
      </Row>
      {error && (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      )}
      <StatusLine status={status} />
    </Surface>
  );
}

export function ExtraRow({
  registry,
  status,
  busy,
  onChange,
  onRemove,
}: Readonly<{
  registry: ExtraRegistry;
  status: StoreRegistry;
  busy: boolean;
  onChange: (next: ExtraRegistry) => void;
  onRemove: () => void;
}>) {
  const t = useT();
  return (
    <Surface elevated pad="none" radius="xl" p={16} gap={8}>
      <Row wrap gap={8}>
        <Field.Root label={t('admin.registriesName')} hideLabel w={176}>
          <Field.Input
            icon="tag"
            value={registry.name}
            onValueChange={(name) => onChange({ ...registry, name })}
            placeholder={t('admin.registriesName')}
          />
        </Field.Root>
        <Switch
          checked={registry.enabled}
          onCheckedChange={(enabled) => onChange({ ...registry, enabled })}
          label={registry.name || registry.url}
        />
        <Text variant="meta" color="textDim">
          {registry.enabled ? t('admin.modulesEnabled') : t('admin.modulesDisabled')}
        </Text>
        <Spacer />
        <IconButton
          variant="ghost"
          icon="trash"
          label={t('admin.registriesRemove')}
          onPress={busy ? () => {} : onRemove}
        />
      </Row>
      <Field.Root label="URL" hideLabel>
        <Field.Input
          type="url"
          icon="world"
          value={registry.url}
          onValueChange={(url) => onChange({ ...registry, url })}
          placeholder="https://.../modules.json"
        />
      </Field.Root>
      <StatusLine status={status} />
    </Surface>
  );
}
