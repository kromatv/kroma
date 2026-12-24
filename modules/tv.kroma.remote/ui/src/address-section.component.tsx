import { useT } from '@kromatv/module-sdk';
import { Field, Surface } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type RemoteAccessView, useSave } from './api.gen';
import { SaveRow } from './save-row.component';

/** The public address share and Quick Connect links are made with, whatever leads to it. */
export function AddressSection({ view }: Readonly<{ view: RemoteAccessView }>) {
  const t = useT();
  const save = useSave();
  const [url, setUrl] = useState(view.url);
  return (
    <Surface elevated border="border" pad="none" px={22} py={20} mt={24}>
      <Field.Root label={t('admin.customUrl')} value={url} onValueChange={setUrl} mb={12}>
        <Field.Input placeholder="https://kroma.example.com" />
        <Field.Hint>{t('admin.customUrlHint')}</Field.Hint>
      </Field.Root>
      <SaveRow isBusy={save.busy} onSave={() => save.run({ enabled: view.enabled, url })} />
    </Surface>
  );
}
