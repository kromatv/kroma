import { apiErrorText, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useTorrentsApi } from './api.hook';
import type { ClientTestState } from './download-client-card.component';

/** The connection test of each client, by its id, and the way to run one. */
export function useClientTests() {
  const t = useT();
  const torrents = useTorrentsApi();
  const [tests, setTests] = useState<Record<string, ClientTestState>>({});

  const test = async (id: string) => {
    const mark = (state: ClientTestState) => setTests((was) => ({ ...was, [id]: state }));
    mark({ busy: true });
    try {
      mark({ result: await torrents.testClient(id) });
    } catch (error) {
      mark({ error: apiErrorText(error, t('dlclients.testFailed')) });
    }
  };

  return { tests, test };
}
