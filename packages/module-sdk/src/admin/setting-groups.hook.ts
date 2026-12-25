import { apiErrorText } from '@kromatv/client';
import type { SettingGroup } from '@kromatv/client/admin';
import { useT } from '@kromatv/ui';
import { useStableCallback } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { applySetting } from './apply-setting';
import { useAdminHost } from './context';

/** Why the server kept the stored value of the setting `key`. */
export interface Refusal {
  key: string;
  text: string;
}

function useStoredGroups(view: string) {
  const { client } = useAdminHost();
  // `null` is "not answered yet"; an empty array is a view with no groups.
  const [groups, setGroups] = useState<SettingGroup[] | null>(null);
  const [failed, setFailed] = useState<{
    error: unknown;
    view: string;
    attempt: number;
  } | null>(null);

  // One fetch, reused as the retry: a view that failed offers to ask again
  // rather than stranding the page on an empty panel.
  const [attempt, setAttempt] = useState(0);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `attempt` is an intentional re-run key (the retry), not something the effect reads
  useEffect(() => {
    let active = true;
    client.admin
      .settings(view)
      .then((r) => active && setGroups(r.groups))
      .catch((e: unknown) => active && setFailed({ error: e, view, attempt }));
    return () => {
      active = false;
    };
  }, [client, view, attempt]);

  const failure = failed?.view === view && failed.attempt === attempt ? failed : null;
  return { groups, setGroups, failure, retry: () => setAttempt((n) => n + 1) };
}

/** The groups of one settings view, and the write that changes a setting: shown
 *  at once, and put back to what the server holds when it refuses. */
export function useSettingGroups(view: string, onSaved: () => void) {
  const { client } = useAdminHost();
  const t = useT();
  const { groups, setGroups, failure, retry } = useStoredGroups(view);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const set = useStableCallback((key: string, value: unknown) => {
    setRefusal(null);
    setGroups((gs) => (gs ? applySetting(gs, key, value) : gs));
    client.admin
      .updateSettings({ [key]: value })
      .then(onSaved)
      .catch((e: unknown) => {
        setRefusal({ key, text: apiErrorText(e, t('modules.actionFailed')) });
        retry();
      });
  });

  return { groups, failure, refusal, set, retry };
}
