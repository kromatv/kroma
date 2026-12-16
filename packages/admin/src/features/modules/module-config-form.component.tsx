import { apiErrorText } from '@kromatv/client';
import type { ModuleConfigForm as Form, ModuleId } from '@kromatv/client/modules';
import { FieldForm, useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, Row, Text } from '@kromatv/ui/kit';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { draftOf, patchOf, shownFields } from '#admin/features/modules/module-config';

const formKey = (id: ModuleId) => ['admin', 'module-config', id];

/** The settings a module declares under `config`, drawn from the form the server
 *  words in the admin's language, and saved through it. */
export function ModuleConfigForm({ moduleId }: Readonly<{ moduleId: ModuleId }>) {
  const { client } = useAdminHost();
  const { data } = useQuery({
    queryKey: formKey(moduleId),
    queryFn: () => client.modules.config(moduleId),
  });
  return data ? <ConfigEditor moduleId={moduleId} initial={data} /> : null;
}

function ConfigEditor({ moduleId, initial }: Readonly<{ moduleId: ModuleId; initial: Form }>) {
  const t = useT();
  const { client } = useAdminHost();
  const queryClient = useQueryClient();
  const { busy, error, run } = useAsyncAction();
  const [form, setForm] = useState(initial);
  const [draft, setDraft] = useState(() => draftOf(initial));
  const changes = patchOf(form.fields, draftOf(form), draft);

  const save = () =>
    run(
      async () => {
        const saved = await client.modules.saveConfig(moduleId, changes);
        queryClient.setQueryData(formKey(moduleId), saved);
        setForm(saved);
        setDraft(draftOf(saved));
      },
      (e) => apiErrorText(e, t('requests.actionFailed')),
    );

  return (
    <Box gap={16} pt={12}>
      <FieldForm
        fields={shownFields(form, t('admin.secretReplace'))}
        values={draft}
        onChange={(key, value) => setDraft((d) => ({ ...d, [key]: value }))}
      />
      {error ? (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      ) : null}
      <Row justify="flex-end">
        <Button
          variant="outline"
          active
          size="sm"
          label={t('common.save')}
          loading={busy}
          disabled={Object.keys(changes).length === 0}
          onPress={() => void save()}
        />
      </Row>
    </Box>
  );
}
