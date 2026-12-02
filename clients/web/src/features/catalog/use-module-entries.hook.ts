import { apiErrorText } from '@kromatv/client';
import { ItemId, ShowId } from '@kromatv/client/media';
import type { ActionOutcome, ActionTitle, ContributedAction } from '@kromatv/client/ui';
import { useT } from '@kromatv/ui';
import { hasGlyph, type IconName, toast } from '@kromatv/ui/kit';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { WebRuntime } from '#web/shared/lib/api';
import type { TitleView } from '#web/shared/lib/title-view';
import { useWebRuntime } from '#web/shared/lib/web-runtime';

/** One entry a module adds to a title's More menu. */
export interface ModuleEntry {
  key: string;
  icon: IconName;
  label: string;
  onSelect: () => void;
}

const SLOT = 'title.actions';

const titleOf = (kind: TitleView['kind'], localId: string): ActionTitle =>
  kind === 'show'
    ? { kind: 'show', id: ShowId.parse(localId) }
    : { kind: 'movie', id: ItemId.parse(localId) };

const offered = (title: ActionTitle) => (action: ContributedAction) => {
  const kinds = action.when?.kind;
  return action.slot === SLOT && (!kinds || kinds.includes(title.kind));
};

const iconOf = (action: ContributedAction): IconName =>
  action.icon && hasGlyph(action.icon) ? action.icon : 'puzzle';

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
  const title = titleOf(kind, localId);
  const run = (action: ContributedAction) =>
    client.ui
      .run(action, title)
      .then(shown(title))
      .catch((error: unknown) => {
        toast({ message: apiErrorText(error, t('error.serverBody')), icon: 'alert-triangle' });
      });
  return data.actions.filter(offered(title)).map((action) => ({
    key: `module:${action.module}:${action.id}`,
    icon: iconOf(action),
    label: action.label,
    onSelect: () => void run(action),
  }));
}
