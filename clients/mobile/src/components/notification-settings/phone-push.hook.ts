import { disablePush, enablePush, type PushBlocker } from '@kromatv/client/notifications';
import { blockerOf, PUSH_BLOCKER_LABEL } from '@kromatv/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useT } from '#mobile/lib/i18n';
import { createNativePush } from '#mobile/lib/notifications/push';
import { useClient } from '#mobile/lib/session';

function usePhone() {
  const t = useT();
  const phone = useMemo(() => createNativePush(t), [t]);
  const [blocker, setBlocker] = useState<PushBlocker | null>(null);
  useEffect(() => {
    void phone.blocker().then(setBlocker);
  }, [phone]);
  return { phone, blocker, setBlocker };
}

/** Push on this phone: whether it is on, why it cannot be, and the switch, with
 *  what went wrong the last time it was pressed. */
export function usePhonePush() {
  const t = useT();
  const client = useClient();
  const queries = useQueryClient();
  const { phone, blocker, setBlocker } = usePhone();
  const [failure, setFailure] = useState<string | null>(null);
  const keyQuery = client.query.notifications.push.key();
  const on = useQuery(keyQuery).data?.subscribed ?? false;

  const toggle = useMutation({
    mutationFn: () => (on ? disablePush(phone, client) : enablePush(phone, client)),
    onSuccess: async () => {
      setFailure(null);
      setBlocker(await phone.blocker());
      await queries.invalidateQueries({ queryKey: keyQuery.queryKey });
    },
    onError: (error) => {
      const reason = blockerOf(error);
      setFailure(t(reason ? PUSH_BLOCKER_LABEL[reason] : 'push.failed'));
    },
  });

  return {
    on,
    blocked: blocker && t(PUSH_BLOCKER_LABEL[blocker]),
    failure,
    pending: toggle.isPending,
    toggle: () => toggle.mutate(),
  };
}
