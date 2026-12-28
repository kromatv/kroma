import { apiErrorText, type KromaClient } from '@kromatv/client';
import type { BackupImportOptions } from '@kromatv/client/admin';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { asksFirst, type RemovedLibraries, toShow } from '#admin/features/backup/backup-restore';

/** What a restore brought back, and the ids of the modules whose data it did not. */
export interface RestoredBackup {
  users: number;
  leftOut: readonly string[];
}

type Outcome = { restored: RestoredBackup } | { removing: RemovedLibraries };

interface Restore {
  file: Blob;
  options: BackupImportOptions;
  removing: RemovedLibraries | null;
}

async function previewThenRestore(client: KromaClient, restore: Restore): Promise<Outcome> {
  const { file, options, removing } = restore;
  const shown = asksFirst(options, removing)
    ? toShow((await client.admin.backup.preview(file, options)).removedLibraries)
    : null;
  if (shown) {
    return { removing: shown };
  }
  const { imported, leftOut } = await client.admin.backup.import(file, options);
  return { restored: { users: imported.users ?? 0, leftOut } };
}

interface RestoreProps {
  file: Blob;
  encrypted: boolean;
  onDone: (restored: RestoredBackup) => void;
}

/** The import dialog's state: the password and reset the owner chose, the
 * libraries a reset would remove once the server named them, and `run`, which
 * asks for that list before a reset and restores once it was shown. */
export function useBackupRestore({ file, encrypted, onDone }: RestoreProps) {
  const t = useT();
  const { client } = useAdminHost();
  const [password, setPassword] = useState('');
  const [reset, setReset] = useState(false);
  const [removing, setRemoving] = useState<RemovedLibraries | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = { password: encrypted ? password.trim() || undefined : undefined, reset };

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const outcome = await previewThenRestore(client, { file, options, removing });
      if ('restored' in outcome) {
        onDone(outcome.restored);
      } else {
        setRemoving(outcome.removing);
      }
    } catch (e) {
      setError(apiErrorText(e, t('admin.backupImportFailed')));
    } finally {
      setBusy(false);
    }
  }
  return { password, setPassword, reset, setReset, removing, busy, error, run };
}
