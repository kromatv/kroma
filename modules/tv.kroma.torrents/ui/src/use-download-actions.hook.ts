import { useState } from 'react';
import { useTorrentsApi } from './api.hook';
import { ContentsModal } from './contents-modal.component';
import type { DownloadHandlers } from './download-actions-menu.component';
import { LinkModal } from './link-modal.component';
import type { DownloadView } from './schemas';

function useFollowed(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const follow = (work: Promise<unknown>) => {
    setBusy(true);
    void work
      .catch(() => undefined)
      .finally(() => {
        setBusy(false);
        void reload();
      });
  };
  return { busy, follow };
}

/** What the page can do to the queue: `handlersFor` one download, `bulk` for
 *  all of them, each followed by `reload`. A removal waits in `removing` until
 *  `remove` or `cancelRemoval` answers it. */
export function useDownloadActions(reload: () => Promise<void>) {
  const torrents = useTorrentsApi();
  const { busy, follow } = useFollowed(reload);
  const [removing, setRemoving] = useState<DownloadView | null>(null);

  const relink = async (dl: DownloadView) => {
    if (await LinkModal.call({ dl })) {
      await reload();
    }
  };

  const handlersFor = (dl: DownloadView): DownloadHandlers => ({
    onPause: () => follow(torrents.pause(dl.id)),
    onResume: () => follow(torrents.resume(dl.id)),
    onRetry: () => follow(torrents.retry(dl.id)),
    onAskPeers: () => follow(torrents.reannounce(dl.id)),
    onRelink: () => void relink(dl),
    onContents: () => void ContentsModal.call({ dl }),
    onRemove: () => setRemoving(dl),
  });

  const bulk = {
    onPause: () => follow(torrents.pauseAll()),
    onResume: () => follow(torrents.resumeAll()),
    onAskPeers: () => follow(torrents.reannounceAll()),
  };

  const remove = (dl: DownloadView, options: { deleteData: boolean }) => {
    setRemoving(null);
    follow(torrents.remove(dl.id, options));
  };

  return { busy, handlersFor, bulk, removing, remove, cancelRemoval: () => setRemoving(null) };
}
