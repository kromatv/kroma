import type { AdminLibrary } from '@kromatv/client/library';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';
import { useShownLongEnough } from '#admin/features/libraries/use-shown-long-enough.hook';

const SHOWN_MS = 1200;

/** Scans a library's folders now. It says so long enough to be read, however
 *  soon the server answers. */
export function LibraryScanButton({ lib }: Readonly<{ lib: AdminLibrary }>) {
  const t = useT();
  const { client } = useAdminHost();
  const { busy, run } = useAsyncAction();
  const shownLongEnough = useShownLongEnough(SHOWN_MS);
  const scan = async () => {
    await Promise.all([client.library.scan(lib.id), shownLongEnough()]);
  };
  return (
    <Button
      variant="glass"
      size="sm"
      icon="refresh"
      label={busy ? t('admin.scanning') : t('admin.scan')}
      onPress={() => void run(scan)}
      loading={busy}
    />
  );
}
