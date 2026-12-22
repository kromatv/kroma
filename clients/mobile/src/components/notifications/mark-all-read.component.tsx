import { Icon, IconButton } from '@kromatv/ui/kit';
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

/** Marks the whole inbox read. A refusal is said through `onError`, which is
 *  given `null` when a new attempt starts. */
export function MarkAllRead({ onError }: Readonly<{ onError: Report }>) {
  const t = useT();
  const { busy, markAll } = useMarkAll(onError);

  return (
    <IconButton
      variant="ghost"
      diameter={40}
      glyph={22}
      hitSlop={10}
      disabled={busy}
      label={t('notifications.markAllRead')}
      onPress={() => void markAll()}
    >
      <Icon name="checks" size={22} thickness={2} color="accentText" />
    </IconButton>
  );
}
