import { z } from 'zod';

/** What a slot takes from a module, set by whoever opens the slot. A `panel`
 *  is a component of the module's own page bundle, drawn by the web client. */
export const SlotKind = z.enum(['panel']);
export type SlotKind = z.infer<typeof SlotKind>;

/** Every place the core opens for modules, by name, with what each takes. */
export const CORE_SLOTS = {
  'library.upgrades': 'panel',
  'monitoring.detail': 'panel',
  'monitoring.search': 'panel',
  'requests.detail': 'panel',
  'requests.episode.progress': 'panel',
} as const satisfies Record<string, SlotKind>;
export type CoreSlot = keyof typeof CORE_SLOTS;

const SLOT_NAME = /^(?:[a-z0-9]+(?:\.[a-z0-9-]+)+\/)?[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*$/;
const ENTRY_ID = /^[a-z][a-z0-9-]*$/;

/** One thing a module puts in a slot. */
export const UiEntry = z.strictObject({
  id: z
    .string()
    .regex(ENTRY_ID)
    .describe(
      "What this entry is called among the module's own, in kebab-case, such as search. Unique within the module, and kept from one version to the next.",
    ),
});
export type UiEntry = z.infer<typeof UiEntry>;

/** The slots a module fills, by slot name. */
export const Ui = z.record(
  z
    .string()
    .regex(SLOT_NAME)
    .describe(
      'A slot: a core one by its bare name, such as requests.detail, or one a module opens as <its id>/<name>.',
    ),
  z.array(UiEntry).min(1),
);
export type Ui = z.infer<typeof Ui>;

const KINDS: ReadonlyMap<string, SlotKind> = new Map(Object.entries(CORE_SLOTS));

/** The kind of a core slot, or `null` for a name the core does not open. */
export function coreSlotKind(name: string): SlotKind | null {
  return KINDS.get(name) ?? null;
}

/** The slots in `ui` that take a component, which the module's `defineModule`
 *  has to fill, in the order `ui` lists them. */
export function panelSlotsOf(ui: Ui | null | undefined): string[] {
  return Object.keys(ui ?? {}).filter((name) => coreSlotKind(name) === 'panel');
}

function slotProblem(name: string, entries: readonly UiEntry[]): string | null {
  const kind = coreSlotKind(name);
  if (kind === null) {
    return `ui: "${name}" is not a slot the core opens`;
  }
  if (kind === 'panel' && entries.length > 1) {
    return `ui: "${name}" takes one panel from a module, and lists ${entries.length}`;
  }
  return null;
}

/** What a module's `ui` gets wrong, worded for its author: a slot nothing
 *  opens, a panel slot filled twice, and an id written twice. */
export function uiProblems(ui: Ui): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const [name, entries] of Object.entries(ui)) {
    const problem = slotProblem(name, entries);
    if (problem !== null) {
      problems.push(problem);
    }
    for (const { id } of entries) {
      if (seen.has(id)) {
        problems.push(`ui: the id "${id}" is used twice`);
      }
      seen.add(id);
    }
  }
  return problems;
}
