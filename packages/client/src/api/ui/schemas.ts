import { z } from 'zod';
import type { ItemId, ShowId } from '../media';
import { ModuleId } from '../modules/ids';

export const ActionTitleKind = z.enum(['movie', 'show', 'episode']);
export type ActionTitleKind = z.infer<typeof ActionTitleKind>;

/** One entry a module adds to a title's menu, as this viewer may run it.
 * `slot` names the menu (`title.actions`, `episode.actions`), `label` is in the
 * viewer's language, and `when.kind`, absent, offers it on every kind. */
export const ContributedAction = z.object({
  module: ModuleId,
  id: z.string().nonempty(),
  slot: z.string().nonempty(),
  label: z.string(),
  icon: z.string().nullish(),
  when: z.object({ kind: z.array(ActionTitleKind).nullish() }).nullish(),
});
export type ContributedAction = z.infer<typeof ContributedAction>;

/** Every module action this viewer may run, in the order the server lists
 * them. An entry this build cannot read is left out rather than failing the
 * list. */
export const ContributedActions = z.object({
  actions: z.array(z.unknown()).transform((entries) =>
    entries.flatMap((entry) => {
      const parsed = ContributedAction.safeParse(entry);
      return parsed.success ? [parsed.data] : [];
    }),
  ),
});
export type ContributedActions = z.infer<typeof ContributedActions>;

export type ActionTitle =
  | { kind: Exclude<ActionTitleKind, 'show'>; id: ItemId }
  | { kind: 'show'; id: ShowId };

/** What running an action did, for the client to show: a `notice` to read, a
 * path in the app to `open`, or the title to `refresh`. */
export const ActionOutcome = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('notice'), text: z.string() }),
  z.object({ kind: z.literal('open'), to: z.string().regex(/^\/(?![/\\])/) }),
  z.object({ kind: z.literal('refresh') }),
]);
export type ActionOutcome = z.infer<typeof ActionOutcome>;
