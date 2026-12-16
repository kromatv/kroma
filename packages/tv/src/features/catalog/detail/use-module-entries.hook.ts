import { apiErrorText, type KromaClient } from '@kromatv/client';
import type { ActionOutcome, ContributedAction } from '@kromatv/client/ui';
import { type ActionEntry, actionEntries, actionTitleOf } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { hasGlyph, type IconName, toast } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { useClient } from '#tv/shared/navigation/router';

type Actions = readonly ContributedAction[];

const listed = new WeakMap<KromaClient, Promise<Actions>>();

async function read(client: KromaClient): Promise<Actions> {
  try {
    return (await client.ui.actions()).actions;
  } catch {
    return [];
  }
}

function actionsOf(client: KromaClient): Promise<Actions> {
  const known = listed.get(client) ?? read(client);
  listed.set(client, known);
  return known;
}

function useActions(client: KromaClient): Actions {
  const [held, setHeld] = useState<{ client: KromaClient; actions: Actions } | null>(null);
  useEffect(() => {
    let live = true;
    void actionsOf(client).then((actions) => {
      if (live) {
        setHeld({ client, actions });
      }
    });
    return () => {
      live = false;
    };
  }, [client]);
  return held?.client === client ? held.actions : [];
}

const said = (t: Translate) => (outcome: ActionOutcome, action: ContributedAction) => {
  toast({
    message:
      outcome.kind === 'notice'
        ? outcome.text
        : t('content.moduleActionDone', { action: action.label }),
  });
};

/** What the server's modules add to the More menu of a film or a series, each
 * run on the server when picked and its answer shown as a toast: the module's
 * notice, or the action's name and done when it asks to open a page or reload
 * the title. The list is read once per server and is empty until it lands. */
export function useModuleEntries(kind: 'movie' | 'show', id: string): ActionEntry<IconName>[] {
  const t = useT();
  const client = useClient();
  const actions = useActions(client);
  return actionEntries(actions, actionTitleOf(kind, id), {
    client,
    known: hasGlyph,
    fallback: 'puzzle',
    shown: said(t),
    failed: (error) =>
      toast({ message: apiErrorText(error, t('error.serverBody')), icon: 'alert-triangle' }),
  });
}
