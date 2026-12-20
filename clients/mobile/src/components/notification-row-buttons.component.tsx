import { NotificationButtons } from '@kromatv/admin';
import { apiErrorText } from '@kromatv/client';
import type { Notification } from '@kromatv/client/notifications';
import { useT } from '#mobile/lib/i18n';
import { usePathFollower } from '#mobile/lib/modules/router-stand-in';
import { useRefreshNotifications } from '#mobile/lib/notifications';
import { useClient } from '#mobile/lib/session';

function usePress(row: Notification, onError: (message: string | null) => void) {
  const t = useT();
  const client = useClient();
  const follow = usePathFollower();
  const refresh = useRefreshNotifications();
  return async (action: string) => {
    onError(null);
    try {
      const { href } = await client.notifications.press(row.id, action);
      if (href) {
        follow(href);
      }
    } catch (error) {
      onError(apiErrorText(error, t('error.serverBody')));
    } finally {
      refresh();
    }
  };
}

/** A row's buttons in the inbox, pressed on the server with this session: a
 *  link button opens where the server answers, and a refusal is said through
 *  `onError`. An archived row shows none. */
export function NotificationRowButtons({
  row,
  archived,
  onError,
}: Readonly<{ row: Notification; archived: boolean; onError(message: string | null): void }>) {
  const press = usePress(row, onError);
  if (archived) {
    return null;
  }
  return <NotificationButtons actions={row.actions} inset={TEXT_INSET} onPress={press} />;
}

const TEXT_INSET = 76;
