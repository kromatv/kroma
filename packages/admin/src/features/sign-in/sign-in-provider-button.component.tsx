import { resolveImageUrl } from '@kromatv/core';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Field, hasGlyph, Row, Select, Text } from '@kromatv/ui/kit';
import { ProviderMark } from '#admin/features/sign-in/provider-mark.component';
import type { ProviderForm } from '#admin/shared/sign-in/sign-in-form';
import {
  PRESET_NOTES,
  PROVIDER_ICONS,
  type PresetCatalog,
  presetOf,
  presetPatch,
} from '#admin/shared/sign-in/sign-in-presets';

const OTHER = 'other';

interface ButtonProps {
  provider: ProviderForm;
  catalog: PresetCatalog;
  set: (patch: Partial<ProviderForm>) => void;
}

function presetItems(catalog: PresetCatalog, apiBase: string) {
  return catalog.map((known) => (
    <Select.Item key={known.id} value={known.id} label={known.name}>
      <Select.Media>
        <ProviderMark icon={known.icon} image={resolveImageUrl(apiBase, known.logo)} size={18} />
      </Select.Media>
    </Select.Item>
  ));
}

function PresetField({ provider: p, catalog, set }: Readonly<ButtonProps>) {
  const t = useT();
  const { apiBase } = useAdminHost();
  const preset = presetOf(catalog, p.preset);
  const note = PRESET_NOTES[p.preset];
  return (
    <Field.Root label={t('admin.signInPreset')} flex minW={220} maxW={320}>
      <Select.Root
        label={t('admin.signInPreset')}
        value={preset ? preset.id : OTHER}
        onValueChange={(id) => set(presetPatch(p, preset, presetOf(catalog, id)))}
      >
        <Select.Trigger block />
        {presetItems(catalog, apiBase)}
        <Select.Item value={OTHER} icon="key">
          {t('admin.signInPresetOther')}
        </Select.Item>
      </Select.Root>
      <Field.Hint>{note ? t(note) : t('admin.signInPresetHint')}</Field.Hint>
    </Field.Root>
  );
}

function IconField({ provider: p, set }: Readonly<Omit<ButtonProps, 'catalog'>>) {
  const t = useT();
  return (
    <Field.Root label={t('admin.signInIcon')} w={200}>
      <Select.Root
        label={t('admin.signInIcon')}
        value={hasGlyph(p.icon) ? p.icon : 'key'}
        onValueChange={(icon) => set({ icon })}
      >
        <Select.Trigger block />
        {PROVIDER_ICONS.map((choice) => (
          <Select.Item key={choice.icon} value={choice.icon} icon={choice.icon}>
            {t(choice.labelKey)}
          </Select.Item>
        ))}
      </Select.Root>
    </Field.Root>
  );
}

/** What a provider's button looks like: which provider it is, the name it
 * reads, and an icon when it has no mark. Choosing a provider fills the rest
 * of the form with what that provider starts from. */
export function ButtonFields(props: Readonly<ButtonProps>) {
  const t = useT();
  const { provider: p, set } = props;
  return (
    <>
      <Text variant="overline" color="textDim" mb={12}>
        {t('admin.signInSectionButton')}
      </Text>
      <Row wrap gap={16} align="flex-start">
        <PresetField {...props} />
        <Field.Root label={t('admin.signInName')} flex minW={220} maxW={320}>
          <Field.Input
            icon="tag"
            value={p.label}
            onValueChange={(label) => set({ label })}
            placeholder={t('admin.signInNamePlaceholder')}
          />
          <Field.Hint>{t('admin.signInNameHint')}</Field.Hint>
        </Field.Root>
        {presetOf(props.catalog, p.preset) ? null : <IconField provider={p} set={set} />}
      </Row>
    </>
  );
}
