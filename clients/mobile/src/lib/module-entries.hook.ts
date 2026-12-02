import { apiErrorText } from '@kromatv/client';
import type { ActionOutcome, ActionTitle, ContributedAction } from '@kromatv/client/ui';
import { type ActionEntry, actionEntries, actionTitleOf } from '@kromatv/core';
import { hasGlyph, type IconName } from '@kromatv/ui/kit';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';

function useShown(title: ActionTitle) {
  const t = useT();
  const client = useClient();
  const queryClient = useQueryClient();
  const subject =
    title.kind === 'show' ? client.query.media.show(title.id) : client.query.media.item(title.id);
  return (outcome: ActionOutcome, action: ContributedAction) => {
    if (outcome.kind === 'notice') {
      Alert.alert(outcome.text);
    } else if (outcome.kind === 'open') {
      Alert.alert(t('content.moduleActionDone', { action: action.label }));
    } else {
      void queryClient.invalidateQueries({ queryKey: subject.queryKey });
    }
  };
}

/** What the server's modules add to the More sheet of a film, a series or an
 * episode, each run on the server when picked: the module's notice in an
 * alert, the title reloaded when it asks, and the action's name and done when
 * it asks for a page only the web app has. Empty until the list lands. */
export function useModuleEntries(kind: ActionTitle['kind'], id: string): ActionEntry<IconName>[] {
  const t = useT();
  const client = useClient();
  const title = actionTitleOf(kind, id);
  const shown = useShown(title);
  const { data } = useQuery({ ...client.query.ui.actions(), staleTime: 10 * 60_000, retry: false });
  return actionEntries(data?.actions ?? [], title, {
    client,
    known: hasGlyph,
    fallback: 'puzzle',
    shown,
    failed: (error) => Alert.alert(apiErrorText(error, t('error.serverBody'))),
  });
}
