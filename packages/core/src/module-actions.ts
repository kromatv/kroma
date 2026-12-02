import type { KromaClient } from '@kromatv/client';
import { ItemId, ShowId } from '@kromatv/client/media';
import type { ActionOutcome, ActionTitle, ContributedAction } from '@kromatv/client/ui';

/** A title page's subject as a module action takes it: a film or an episode
 *  by its item id, a series by its show id. */
export function actionTitleOf(kind: ActionTitle['kind'], id: string): ActionTitle {
  return kind === 'show' ? { kind, id: ShowId.parse(id) } : { kind, id: ItemId.parse(id) };
}

/** The menu a title's module actions belong to: an episode's own, or the one
 *  of a film or a series. */
export const actionSlotOf = (title: ActionTitle): string =>
  title.kind === 'episode' ? 'episode.actions' : 'title.actions';

/** How a client draws and runs module actions: through `client`, with the
 *  icons `known` tells apart and `fallback` for any other, handing what the
 *  server answered to `shown` and why an action did not run to `failed`. */
export interface ActionMenu<I extends string> {
  client: KromaClient;
  known: (name: string) => name is I;
  fallback: I;
  shown: (outcome: ActionOutcome, action: ContributedAction) => void;
  failed: (error: unknown) => void;
}

/** A module action as an entry of a More menu. */
export interface ActionEntry<I extends string> {
  key: string;
  icon: I;
  label: string;
  onSelect: () => void;
}

const runsOn = (title: ActionTitle) => (action: ContributedAction) => {
  const kinds = action.when?.kind;
  return action.slot === actionSlotOf(title) && (!kinds || kinds.includes(title.kind));
};

const runner =
  <I extends string>(menu: ActionMenu<I>, title: ActionTitle) =>
  (action: ContributedAction): Promise<void> =>
    menu.client.ui.run(action, title).then((outcome) => menu.shown(outcome, action), menu.failed);

/** The module actions a More menu offers on `title`: those of its menu that run
 *  on its kind, in the order the server lists them, each keyed apart from the
 *  core's entries, drawn with an icon the client has and run on the server
 *  when picked. */
export function actionEntries<I extends string>(
  actions: readonly ContributedAction[],
  title: ActionTitle,
  menu: ActionMenu<I>,
): ActionEntry<I>[] {
  const run = runner(menu, title);
  return actions.filter(runsOn(title)).map((action) => ({
    key: `module:${action.module}:${action.id}`,
    icon: action.icon && menu.known(action.icon) ? action.icon : menu.fallback,
    label: action.label,
    onSelect: () => void run(action),
  }));
}
