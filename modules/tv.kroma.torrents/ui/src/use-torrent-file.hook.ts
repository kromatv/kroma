import { apiErrorText, useAsyncAction, useT } from '@kromatv/module-sdk';
import type { DropzoneRejection } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useTorrentsApi } from './api.hook';
import { type ReleaseSource, sourceFromTorrent } from './release-source';

export interface TorrentFile {
  busy: boolean;
  error: string | null;
  refusal: string | null;
  take: (file: File | undefined) => void;
  refuse: (rejection: DropzoneRejection | undefined) => void;
}

/** A `.torrent` a person hands over: `take` has the server read it and gives
 *  the release to `onPicked`, `refuse` keeps why one was turned away before it
 *  was sent. */
export function useTorrentFile(onPicked: (source: ReleaseSource) => void): TorrentFile {
  const t = useT();
  const torrents = useTorrentsApi();
  const { busy, error, run } = useAsyncAction();
  const [refusal, setRefusal] = useState<string | null>(null);

  const take = (file: File | undefined) => {
    if (!file) {
      return;
    }
    setRefusal(null);
    void run(
      async () => onPicked(sourceFromTorrent(await torrents.inspectTorrent(file))),
      (e) => apiErrorText(e, t('manual.fileFailed')),
    );
  };

  const refuse = (rejection: DropzoneRejection | undefined) => {
    if (!rejection) {
      return;
    }
    const why = rejection.reason === 'size' ? 'manual.fileTooBig' : 'manual.fileWrongKind';
    setRefusal(t(why, { name: rejection.file.name }));
  };

  return { busy, error, refusal, take, refuse };
}
