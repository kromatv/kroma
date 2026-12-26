import type { StoreBundleInspection } from '@kromatv/client/modules';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useState } from 'react';
import { message } from '#admin/shared/module-api/module-api';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';
import type { PickedFile } from '#admin/shared/platform/admin-platform';

/** Where an import stands: no module read yet, one to accept, or one installed. */
export type ImportStage = 'pick' | 'review' | 'done';

interface Read {
  file: PickedFile;
  bundle: StoreBundleInspection;
}

/** The import of one `.kmod`: read by the server first, so the operator sees
 *  what it is and what it asks for, then installed once they accept. */
export function useModuleImport(refreshAll: () => Promise<void>) {
  const { inspectBundle, installBundle } = useModuleApi();
  const { busy, error, run } = useAsyncAction();
  const [read, setRead] = useState<Read | null>(null);
  const [installed, setInstalled] = useState(false);

  const take = (file: PickedFile | null) => {
    if (file) {
      void run(async () => setRead({ file, bundle: await inspectBundle(file.data) }), message);
    }
  };
  const install = () => {
    if (read) {
      void run(async () => {
        await installBundle(read.file.data);
        setInstalled(true);
        await refreshAll();
      }, message);
    }
  };
  const reviewing = read ? 'review' : 'pick';
  const stage: ImportStage = installed ? 'done' : reviewing;
  return { stage, bundle: read?.bundle ?? null, busy, error, take, install };
}

export type ModuleImport = ReturnType<typeof useModuleImport>;
