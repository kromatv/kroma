import type { PageBarItem } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useRefreshNotifications } from '#mobile/lib/notifications';
import { useClient } from '#mobile/lib/session';

type Report = (message: string | null) => void;

function useMarkAll(onError: Report) {
  const t = useT();
  const client = useClient();
  const refresh = useRefreshNotifications();
  const [busy, setBusy] = useState(false);

  const markAll = async () => {
    setBusy(true);
    onError(null);
    try {
      await client.notifications.markAllRead();
      refresh();
    } catch {
      onError(t('error.serverBody'));
    } finally {
      setBusy(false);
    }
  };
  return { busy, markAll };
}

/** The inbox's action that marks the whole of it read. A refusal is said
 *  through `onError`, which is given `null` when a new attempt starts. */
export function useMarkAllRead(onError: Report): PageBarItem {
  const t = useT();
  const { busy, markAll } = useMarkAll(onError);
  return {
    icon: 'checks',
    label: t('notifications.markAllRead'),
    disabled: busy,
    onPress: () => void markAll(),
  };
}
