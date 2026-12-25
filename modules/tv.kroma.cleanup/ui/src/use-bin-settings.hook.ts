import { apiErrorText, useAdminHost, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useRefresh } from './use-refresh.hook';

interface BinSettings {
  acqRecycleBin?: string;
  acqRecycleDays?: number;
}

/** Writes the bin's settings, which acquisition reads too. `save` answers
 *  whether the server took them, and `error` says why it did not. */
export function useBinSettings() {
  const t = useT();
  const { client } = useAdminHost();
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (settings: BinSettings): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await client.admin.updateSettings({ ...settings });
      await refresh();
      return true;
    } catch (refusal) {
      setError(apiErrorText(refusal, t('modules.actionFailed')));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { save, busy, error };
}
