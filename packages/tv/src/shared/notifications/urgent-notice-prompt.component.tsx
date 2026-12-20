import { apiErrorText } from '@kromatv/client';
import type { NotificationAction } from '@kromatv/client/notifications';
import { useT } from '@kromatv/ui';
import { Button, type ButtonVariant, Dialog, toast } from '@kromatv/ui/kit';
import { useState, useSyncExternalStore } from 'react';
import type { UrgentNotices } from '#tv/shared/notifications/urgent-notices';
import { useUrgentNotices } from '#tv/shared/notifications/use-urgent-notices.hook';

const VARIANT: Record<NotificationAction['style'], ButtonVariant> = {
  primary: 'primary',
  default: 'ghost',
  danger: 'danger',
};

function usePressing(notices: UrgentNotices) {
  const t = useT();
  const [pressing, setPressing] = useState<string | null>(null);
  const press = async (action: string) => {
    setPressing(action);
    try {
      await notices.press(action);
    } catch (error) {
      toast({ message: apiErrorText(error, t('error.serverBody')), icon: 'alert-triangle' });
    } finally {
      setPressing(null);
    }
  };
  return { pressing, press };
}

function Notice({ notices }: Readonly<{ notices: UrgentNotices }>) {
  const row = useSyncExternalStore(notices.subscribe, notices.current);
  const { pressing, press } = usePressing(notices);
  if (!row) {
    return null;
  }
  return (
    <Dialog.Root open width="sm" title={row.title} description={row.body} onClose={notices.dismiss}>
      <Dialog.Footer>
        <Dialog.Actions>
          {row.actions.map((action, at) => (
            <Button
              key={action.id}
              variant={VARIANT[action.style]}
              label={action.label}
              autoFocus={at === 0}
              loading={pressing === action.id}
              disabled={pressing !== null && pressing !== action.id}
              onPress={() => void press(action.id)}
            />
          ))}
        </Dialog.Actions>
      </Dialog.Footer>
    </Dialog.Root>
  );
}

/** Puts an urgent notification in front of the room with its buttons, such as
 *  an invitation to watch together. Back puts it away unanswered. Mounted
 *  inside the focus scope that holds the remote, so the panel takes it. */
export function UrgentNoticePrompt() {
  const notices = useUrgentNotices();
  return notices ? <Notice notices={notices} /> : null;
}
