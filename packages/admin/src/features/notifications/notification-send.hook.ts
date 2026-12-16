import { apiErrorText } from '@kromatv/client';
import { NotificationCategory, NotificationTarget } from '@kromatv/client/notifications';
import { useAdminHost, useAsyncAction } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { useState } from 'react';

/** What the composer holds, and one to one what the server is asked to send. */
export interface Draft {
  title: string;
  body: string;
  category: NotificationCategory;
  link: string;
  imageUrl: string;
}

const EMPTY: Draft = { title: '', body: '', category: 'system', link: '', imageUrl: '' };

function useDraft() {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [target, setTarget] = useState<NotificationTarget>('me');
  const [sent, setSent] = useState<number | null>(null);
  const edit = (patch: Partial<Draft>) => {
    setDraft((was) => ({ ...was, ...patch }));
    setSent(null);
  };
  const sort = (next: string) => {
    const parsed = NotificationCategory.safeParse(next);
    if (parsed.success) {
      edit({ category: parsed.data });
    }
  };
  const aim = (next: string) => {
    const parsed = NotificationTarget.safeParse(next);
    if (parsed.success) {
      setTarget(parsed.data);
      setSent(null);
    }
  };
  return { draft, edit, sort, target, aim, sent, setSent };
}

/** The console's notification composer: the draft, who it goes to, and the
 *  send, which goes through the same pipeline as any notification, so
 *  `everyone` reaches every account for real. `sent` is how many devices the
 *  last send reached, until the draft changes. */
export function useNotificationSend() {
  const t = useT();
  const { client } = useAdminHost();
  const { setSent, ...composer } = useDraft();
  const { busy, error, run } = useAsyncAction();
  const { draft, target } = composer;
  const send = () =>
    void run(
      async () => {
        setSent(null);
        const { delivered } = await client.admin.notifications.send({
          title: draft.title,
          body: draft.body,
          category: draft.category,
          link: draft.link || undefined,
          imageUrl: draft.imageUrl || undefined,
          target,
        });
        setSent(delivered);
      },
      (cause) => apiErrorText(cause, t('error.serverBody')),
    );
  return { ...composer, send, busy, error };
}

/** What `useNotificationSend` gives the composer's parts. */
export type NotificationSend = ReturnType<typeof useNotificationSend>;
