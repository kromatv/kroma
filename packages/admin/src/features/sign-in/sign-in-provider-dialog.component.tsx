import { DeleteLine } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Row, Text } from '@kromatv/ui/kit';
import type { SignInDraft, SignInState } from '#admin/features/sign-in/sign-in-draft.hook';
import { AccessFields } from '#admin/features/sign-in/sign-in-provider-access.component';
import { ButtonFields } from '#admin/features/sign-in/sign-in-provider-button.component';
import { ConnectionFields } from '#admin/features/sign-in/sign-in-provider-connection.component';
import { ProviderSwitch } from '#admin/features/sign-in/sign-in-provider-switch.component';
import { TestFields } from '#admin/features/sign-in/sign-in-provider-test.component';
import { DraftDialog } from '#admin/shared/dialogs/draft-dialog.component';
import type { ProviderForm } from '#admin/shared/sign-in/sign-in-form';
import { presetOf } from '#admin/shared/sign-in/sign-in-presets';

interface ProviderDialogProps {
  provider: ProviderForm;
  state: SignInState;
  draft: SignInDraft;
}

function ShownLine({ provider, draft }: Readonly<Omit<ProviderDialogProps, 'state'>>) {
  const t = useT();
  const name = provider.label || t('admin.signInUntitled');
  return (
    <Row between gap={16}>
      <Box shrink={1} minW={0}>
        <Text variant="label">{t('admin.signInShow', { name })}</Text>
      </Box>
      <ProviderSwitch provider={provider} draft={draft} />
    </Row>
  );
}

function ProviderForms({ provider, state, draft }: Readonly<ProviderDialogProps>) {
  const set = (patch: Partial<ProviderForm>) => draft.patch(provider.key, patch);
  return (
    <Box gap={28}>
      <ShownLine provider={provider} draft={draft} />
      <ButtonFields provider={provider} catalog={state.catalog} set={set} />
      <ConnectionFields
        provider={provider}
        preset={presetOf(state.catalog, provider.preset)}
        redirectUris={state.redirectUris}
        set={set}
      />
      <TestFields provider={provider} draft={draft} />
      <AccessFields provider={provider} set={set} />
    </Box>
  );
}

/** Everything an admin sets about one provider, in the order they need it:
 * the button, the connection, the test, then who gets in and, last, what
 * removes it. */
export function ProviderDialog({ provider, state, draft }: Readonly<ProviderDialogProps>) {
  const t = useT();
  return (
    <DraftDialog
      title={provider.label || t('admin.signInUntitled')}
      changed={draft.unsaved}
      busy={draft.status === 'saving'}
      saved={draft.status === 'saved'}
      error={draft.status === 'error' ? draft.error : null}
      onSave={() => void draft.save(state.form)}
      onClose={draft.close}
    >
      <ProviderForms provider={provider} state={state} draft={draft} />
      {provider.fromEnv ? null : (
        <DeleteLine label={t('admin.signInRemove')} onPress={() => draft.remove(provider.key)} />
      )}
    </DraftDialog>
  );
}
