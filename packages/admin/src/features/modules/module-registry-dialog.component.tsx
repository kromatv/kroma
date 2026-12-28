import type { StoreRegistry } from '@kromatv/client/modules';
import type { MessageKey } from '@kromatv/i18n';
import { DeleteLine } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Dialog, Field, Text } from '@kromatv/ui/kit';
import {
  RegistryPreview,
  RegistrySigner,
} from '#admin/features/modules/module-registry-preview.component';
import type { Registries } from '#admin/features/modules/use-registries.hook';
import { type RegistryForm, useRegistryForm } from '#admin/features/modules/use-registry-form.hook';
import { DialogError } from '#admin/shared/dialogs/dialog-error.component';

const EXAMPLE = 'https://github.com/owner/modules';

interface FormProps {
  form: RegistryForm;
}

function AddressField({ form, hint }: Readonly<FormProps & { hint: MessageKey }>) {
  const t = useT();
  return (
    <Field.Root
      label={t('admin.moduleStore.registryAddress')}
      error={form.problem ? t(form.problem) : undefined}
    >
      <Field.Input
        type="url"
        icon="world"
        value={form.typed.address}
        onValueChange={(address) => form.write({ address })}
        placeholder={EXAMPLE}
      />
      <Field.Hint>{t(hint)}</Field.Hint>
    </Field.Root>
  );
}

function NameField({ form }: Readonly<FormProps>) {
  const t = useT();
  return form.read && form.accepted ? (
    <Field.Root label={t('admin.registriesName')}>
      <Field.Input
        icon="tag"
        value={form.typed.name}
        onValueChange={(name) => form.write({ name })}
        placeholder={form.draft.name}
      />
    </Field.Root>
  ) : null;
}

function OfficialForm({ form }: Readonly<FormProps>) {
  const { result } = form.reading;
  return (
    <Box gap={20}>
      <AddressField form={form} hint="admin.registriesOfficialDesc" />
      {result ? <RegistryPreview preview={result} /> : null}
    </Box>
  );
}

interface ExtraFormProps extends FormProps {
  onRemove?: () => void;
  busy: boolean;
}

function ExtraForm({ form, onRemove, busy }: Readonly<ExtraFormProps>) {
  const t = useT();
  const { result } = form.reading;
  return (
    <Box gap={20}>
      <Text variant="meta" color="textMuted">
        {t('admin.registriesTrustNote')}
      </Text>
      <AddressField form={form} hint="admin.moduleStore.registryAddressHint" />
      {result ? <RegistryPreview preview={result} /> : null}
      {form.draft.signer ? <RegistrySigner signer={form.draft.signer} /> : null}
      <NameField form={form} />
      {onRemove ? (
        <DeleteLine
          label={t('admin.moduleStore.registryRemove')}
          onPress={onRemove}
          disabled={busy}
        />
      ) : null}
    </Box>
  );
}

interface FormActionsProps extends FormProps {
  registries: Registries;
  saveLabel: MessageKey;
  onSave: () => void;
  onClose: () => void;
}

function FormActions({ form, registries, saveLabel, onSave, onClose }: Readonly<FormActionsProps>) {
  const t = useT();
  const { reading, read, accepted, changed } = form;
  return (
    <>
      <DialogError error={reading.error ?? registries.error} />
      <Dialog.Actions
        onCancel={onClose}
        cancelLabel={t('common.cancel')}
        onConfirm={read ? onSave : reading.check}
        confirmLabel={t(read ? saveLabel : 'admin.registriesCheck')}
        busy={reading.busy || registries.busy}
        disabled={!accepted || !changed}
      />
    </>
  );
}

interface RegistryDialogProps {
  registries: Registries;
  onClose: () => void;
}

const closingWith = (onClose: () => void) => async (taken: Promise<boolean>) => {
  if (await taken) {
    onClose();
  }
};

/** The form of a registry to add. Its address is read before it is kept, so
 *  what it serves is shown first, or why it cannot be read. */
export function AddRegistryDialog({ registries, onClose }: Readonly<RegistryDialogProps>) {
  const t = useT();
  const form = useRegistryForm(null, registries);
  const settle = closingWith(onClose);
  return (
    <Dialog.Root open width="md" title={t('admin.registriesAdd')} onClose={onClose}>
      <Dialog.Panel>
        <ExtraForm form={form} busy={registries.busy} />
      </Dialog.Panel>
      <Dialog.Footer>
        <FormActions
          form={form}
          registries={registries}
          saveLabel="common.add"
          onSave={() => void settle(registries.add(form.draft))}
          onClose={onClose}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

interface EditRegistryDialogProps extends RegistryDialogProps {
  registry: StoreRegistry;
}

function useTitle({ official, name, url }: StoreRegistry): string {
  const t = useT();
  return official ? t('admin.moduleStore.registryOfficialTitle') : name || url;
}

/** The form of a registry the server reads: the official one, which only has
 *  an address, or one the operator added, which they can also remove. */
export function EditRegistryDialog({
  registry,
  registries,
  onClose,
}: Readonly<EditRegistryDialogProps>) {
  const form = useRegistryForm(registry, registries);
  const settle = closingWith(onClose);
  const remove = () => void settle(registries.remove(registry));
  return (
    <Dialog.Root open width="md" title={useTitle(registry)} onClose={onClose}>
      <Dialog.Panel>
        {registry.official ? (
          <OfficialForm form={form} />
        ) : (
          <ExtraForm form={form} busy={registries.busy} onRemove={remove} />
        )}
      </Dialog.Panel>
      <Dialog.Footer>
        <FormActions
          form={form}
          registries={registries}
          saveLabel="common.save"
          onSave={() => void settle(registries.edit(registry, form.draft))}
          onClose={onClose}
        />
      </Dialog.Footer>
    </Dialog.Root>
  );
}
