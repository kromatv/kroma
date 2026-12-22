import { usePoll } from '@kromatv/module-sdk';
import { useTorrentsApi } from './api.hook';
import { UNCHANGED } from './client-fields';
import { DownloadClientModal } from './download-client-modals.component';
import type { DownloadClientView } from './schemas';
import { useClientAdd } from './use-client-add.hook';

const EVERY_HALF_MINUTE = 30_000;

/** The download clients, `null` while they load. Each change reads them again,
 *  a refused switch too, so the list never shows what the server did not take. */
export function useDownloadClients() {
  const torrents = useTorrentsApi();
  const { canAdd, add } = useClientAdd();
  const { data, reload } = usePoll(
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
    canAdd,
    add: () => reloadAfter(add()),
    edit: (client: DownloadClientView) => reloadAfter(DownloadClientModal.call({ client })),
    change: async (id: string, turned: Readonly<{ enabled: boolean }>) => {
      await torrents.updateClient(id, { ...UNCHANGED, ...turned }).catch(() => undefined);
      await reload();
    },
  };
}
