import type { StoreRegistryPreview } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Box, Callout, Row, Text } from '@kromatv/ui/kit';
import { ModuleIcon } from '#admin/features/modules/module-icon.component';

type Sample = StoreRegistryPreview['modules'][number];

function SampleModule({ module }: Readonly<{ module: Sample }>) {
  const { name } = moduleWords({ ...module, description: '' }, useLocale());
  return (
    <Box w={76} gap={6} align="center">
      <ModuleIcon src={module.icon} size={48} radius="lg" />
      <Text variant="meta" color="textMuted" lines={2} textAlign="center">
        {name}
      </Text>
    </Box>
  );
}

function Unsigned({ count }: Readonly<{ count: number }>) {
  const t = useT();
  return (
    <Callout.Root icon="shield-x">
      <Callout.Title>{t('admin.moduleStore.registryUnsigned', { count })}</Callout.Title>
      <Callout.Detail>{t('admin.moduleStore.registryUnsignedHint')}</Callout.Detail>
    </Callout.Root>
  );
}

/** The one key a registry's modules are signed by, whole, so it can be read
 *  against the one their author publishes. */
export function RegistrySigner({ signer }: Readonly<{ signer: string }>) {
  const t = useT();
  return (
    <Callout.Root icon="shield-check">
      <Callout.Title>{t('admin.moduleStore.registrySigned')}</Callout.Title>
      <Callout.Detail>{t('admin.moduleStore.registrySignedHint')}</Callout.Detail>
      <Text variant="meta" font="mono" selectable>
        {signer}
      </Text>
    </Callout.Root>
  );
}

/** What a registry serves, read before it is added: how many modules and the
 *  first of them, or why it cannot be read. */
export function RegistryPreview({ preview }: Readonly<{ preview: StoreRegistryPreview }>) {
  const t = useT();
  if (!preview.ok) {
    return (
      <Callout.Root tone="danger">
        <Callout.Title>{t('admin.registriesPreviewFail')}</Callout.Title>
        {preview.error ? <Callout.Detail>{preview.error}</Callout.Detail> : null}
      </Callout.Root>
    );
  }
  return (
    <Box gap={14}>
      <Callout.Root tone="success">
        <Callout.Title>
          {t('admin.registriesPreviewOk', { count: preview.moduleCount })}
        </Callout.Title>
      </Callout.Root>
      <Row wrap gap={12} align="flex-start">
        {preview.modules.map((module) => (
          <SampleModule key={module.id} module={module} />
        ))}
      </Row>
      {preview.repository && preview.unsigned > 0 ? <Unsigned count={preview.unsigned} /> : null}
    </Box>
  );
}
