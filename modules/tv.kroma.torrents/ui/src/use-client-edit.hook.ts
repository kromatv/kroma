import { apiErrorText, useAsyncAction, useEnabledEngines, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useTorrentsApi } from './api.hook';
import { clientBody, declaredValues, fieldsOf, UNCHANGED, withFolders } from './client-fields';
import { inWords } from './client-refusal';
import type { DownloadClientView } from './schemas';

/** An existing client under edit, over the fields its engine declares.
 *  `onDone` runs once it is saved or deleted. */
export function useClientEdit(client: DownloadClientView, onDone: () => void) {
  const t = useT();
  const torrents = useTorrentsApi();
  const { busy, error, run } = useAsyncAction();
  const { filled, ...form } = useClientForm(client);

  const attempt = (send: () => Promise<unknown>) =>
    run(
      async () => {
        await send();
        onDone();
      },
      (cause) => apiErrorText(inWords(cause, t), t('requests.actionFailed')),
    );

  return {
    ...form,
    busy,
    error,
    save: () => attempt(() => torrents.updateClient(client.id, { ...UNCHANGED, ...filled })),
    remove: () => attempt(() => torrents.deleteClient(client.id)),
  };
}

function useClientForm({ kind, ...client }: DownloadClientView) {
  const t = useT();
  const engines = useEnabledEngines('tv.kroma.torrents/client');
  const fields = withFolders(fieldsOf(engines, kind), t);
  const [name, setName] = useState(client.name);
  const [values, setValues] = useState<Record<string, string>>({
    url: client.url,
    username: client.username,
    remoteFolder: client.folders.remote,
    localFolder: client.folders.local,
  });
  return {
    fields,
    name,
    setName,
    values,
    setValue: (key: string, value: string) => setValues((was) => ({ ...was, [key]: value })),
    ready: Boolean(values.url?.trim()),
    filled: clientBody({ ...declaredValues(fields, values), name }),
  };
}
