import { apiErrorText } from '@kromatv/client';
import type { ActionOutcome, ActionTitle } from '@kromatv/client/ui';
import { actionEntries, actionTitleOf } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { hasGlyph, type IconName, toast } from '@kromatv/ui/kit';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** One entry a module adds to a title's More menu. */
export interface ModuleEntry {
  key: string;
  icon: IconName;
  label: string;
  onSelect: () => void;
}

const keyOf = ({ catalogQueries }: WebRuntime['queries'], title: ActionTitle) =>
  title.kind === 'show'
    ? catalogQueries.show(title.id).queryKey
    : catalogQueries.item(title.id).queryKey;

function useOutcome() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { queries } = useWebRuntime();
  return (title: ActionTitle) => (outcome: ActionOutcome) => {
    if (outcome.kind === 'notice') {
      toast({ message: outcome.text });
    } else if (outcome.kind === 'open') {
      void navigate({ to: outcome.to });
    } else {
      void queryClient.invalidateQueries({ queryKey: keyOf(queries, title) });
    }
  };
}

/** What the server's modules add to the More menu of the title `localId`, in
 * the order the server lists them, each running on the server when picked.
 * Empty for a title not on disk, and until the server has answered. */
export function useModuleEntries(
  kind: TitleView['kind'],
  localId: string | null | undefined,
): ModuleEntry[] {
  const t = useT();
  const { client, queries } = useWebRuntime();
  const { data } = useQuery(queries.userQueries.moduleActions());
  const shown = useOutcome();
  if (!localId || !data) {
    return [];
  }
  const title = actionTitleOf(kind, localId);
  return actionEntries(data.actions, title, {
    client,
    known: hasGlyph,
    fallback: 'puzzle',
    shown: shown(title),
    failed: (error) =>
      toast({ message: apiErrorText(error, t('error.serverBody')), icon: 'alert-triangle' }),
  });
}
