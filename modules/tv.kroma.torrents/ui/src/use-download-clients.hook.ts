import { apiErrorText, usePoll, useT } from '@kromatv/module-sdk';
import { toast } from '@kromatv/ui/kit';
import { useTorrentsApi } from './api.hook';
import { UNCHANGED } from './client-fields';
import { DownloadClientModal } from './download-client-modals.component';
import type { DownloadClientView } from './schemas';
import { useClientAdd } from './use-client-add.hook';

const EVERY_HALF_MINUTE = 30_000;

/** The download clients, `null` until they are read. Each change reads them
 *  again, so the list never shows what the server did not take. */
export function useDownloadClients() {
  const torrents = useTorrentsApi();
  const { canAdd, add } = useClientAdd();
  const { data, reload, ...read } = usePoll(
    ['admin', 'downloadClients'],
    () => torrents.clients(),
    EVERY_HALF_MINUTE,
  );
  const reloadAfter = async (changed: Promise<boolean>) => {
    if (await changed) {
      await reload();
    }
  };
  return {
    clients: data?.clients ?? null,
    failed: read.failed,
    error: read.error,
    reload,
    canAdd,
    add: () => reloadAfter(add()),
    edit: (client: DownloadClientView) => reloadAfter(DownloadClientModal.call({ client })),
    change: useClientSwitch(reload),
  };
}

/** Turns one client on or off, then runs `onAnswered`: on a refusal too, once a
 *  toast said why. */
function useClientSwitch(onAnswered: () => Promise<void>) {
  const t = useT();
  const torrents = useTorrentsApi();
  return async (id: string, turned: Readonly<{ enabled: boolean }>) => {
    try {
      await torrents.updateClient(id, { ...UNCHANGED, ...turned });
    } catch (error) {
      const message = apiErrorText(error, t('requests.actionFailed'));
      toast({ message, icon: 'alert-triangle' });
    }
    await onAnswered();
  };
}
