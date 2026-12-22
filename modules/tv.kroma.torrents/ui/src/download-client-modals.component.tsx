import { FieldForm, useT } from '@kromatv/module-sdk';
import { Box, Button, Dialog, Field, Text } from '@kromatv/ui/kit';
import { createCallable } from 'react-call';
import { keepsSecrets } from './client-fields';
import type { DownloadClientView } from './schemas';
import { useClientEdit } from './use-client-edit.hook';

/** Edits a client that exists, whose kind is fixed: a new one goes through the
 *  add-engine dialog. Resolves `true` once it is saved or deleted. */
export const DownloadClientModal = createCallable<{ client: DownloadClientView }, boolean>(
  ({ call, client }) => {
    const t = useT();
    const edit = useClientEdit(client, () => call.end(true));
    const cancel = () => call.end(false);
    return (
      <Dialog.Root open title={t('dlclients.edit')} onClose={cancel} width="md">
        <ClientForm client={client} edit={edit} />
        <Dialog.Actions
          onCancel={cancel}
          cancelLabel={t('common.cancel')}
          onConfirm={edit.save}
          confirmLabel={t(edit.busy ? 'common.saving' : 'common.save')}
          busy={edit.busy}
          disabled={!edit.ready}
        >
          {client.builtin ? null : (
            <Button
              variant="dangerGhost"
              size="sm"
              label={t('dlclients.delete')}
              onPress={edit.remove}
              disabled={edit.busy}
            />
          )}
        </Dialog.Actions>
      </Dialog.Root>
    );
  },
);

interface ClientFormProps {
  client: DownloadClientView;
  edit: ReturnType<typeof useClientEdit>;
}

function ClientForm({ client, edit }: Readonly<ClientFormProps>) {
  const t = useT();
  return (
    <Box gap={16}>
      <Field.Root label={t('dlclients.name')} value={edit.name} onValueChange={edit.setName}>
        <Field.Input placeholder={client.kind} />
      </Field.Root>
      <FieldForm fields={edit.fields} values={edit.values} onChange={edit.setValue} />
      {keepsSecrets(client) ? (
        <Text variant="meta" color="text/45">
          {t('dlclients.secretsKept')}
        </Text>
      ) : null}
      {edit.error ? (
        <Text variant="meta" color="dangerHover">
          {edit.error}
        </Text>
      ) : null}
    </Box>
  );
}
