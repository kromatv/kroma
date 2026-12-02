import { z } from 'zod';

/** What a slot takes from a module, set by whoever opens the slot. A `panel`
 *  is a component of the module's own page bundle, drawn by the web client. An
 *  `action` is a menu entry the core draws on every device and runs by calling
 *  one of the module's own routes. */
export const SlotKind = z.enum(['panel', 'action']);
export type SlotKind = z.infer<typeof SlotKind>;

/** Every place the core opens for modules, by name, with what each takes. */
export const CORE_SLOTS = {
  'episode.actions': 'action',
  'library.upgrades': 'panel',
  'monitoring.detail': 'panel',
  'monitoring.search': 'panel',
  'requests.detail': 'panel',
  'requests.episode.progress': 'panel',
  'title.actions': 'action',
} as const satisfies Record<string, SlotKind>;
export type CoreSlot = keyof typeof CORE_SLOTS;

const SLOT_NAME = /^(?:[a-z0-9]+(?:\.[a-z0-9-]+)+\/)?[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*$/;
const ENTRY_ID = /^[a-z][a-z0-9-]*$/;
const MODULE_LOCAL_PATH = /^\/(?!\/)[^?#\s\\]*$/;

const TitleKind = z.enum(['movie', 'show', 'episode']);

/** One thing a module puts in a slot. A panel entry is its id alone; an action
 *  entry adds the fields below, `label` and `call` among them. */
export const UiEntry = z.strictObject({
  id: z
    .string()
    .regex(ENTRY_ID)
    .describe(
      "What this entry is called among the module's own, in kebab-case, such as search. Unique within the module, and kept from one version to the next.",
    ),
  label: z
    .string()
    .nonempty()
    .nullish()
    .describe(
      "An action's menu label, as a key in this module's locales/<code>.json, such as actions.findSubtitles.",
    ),
  icon: z.string().nonempty().nullish().describe("An action's icon, by its name in the kit."),
  when: z
    .strictObject({ kind: z.array(TitleKind).min(1).nullish() })
    .nullish()
    .describe('The titles an action is offered on, by kind. Absent, it is offered on every kind.'),
  requires: z
    .string()
    .nonempty()
    .nullish()
    .describe(
      'The permission a viewer needs to see and run an action, such as settings.manage. Absent, every viewer may.',
    ),
  call: z
    .string()
    .nonempty()
    .nullish()
    .describe(
      "The module's own route an action runs, as a path from its root, such as /actions/find-subtitles. The core POSTs the title to it.",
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

/** Whether a slot name is one a module opens, `<its id>/<name>`, rather than
 *  one of the core's. */
export const isModuleSlot = (name: string): boolean => name.includes('/');

/** What a module's contracts say of a slot a module opens: the kind it takes,
 *  or, worded for the author, why the module cannot fill it. */
export type OpenedSlot = { kind: SlotKind } | { problem: string };

/** Looks a slot a module opens up by its full name, `<definer>/<name>`. */
export type SlotLookup = (name: string) => OpenedSlot;

/** The slots in `ui` that take a component, which the module's `defineModule`
 *  has to fill, in the order `ui` lists them. A slot a module opens is a
 *  panel. */
export function panelSlotsOf(ui: Ui | null | undefined): string[] {
  return Object.keys(ui ?? {}).filter(
    (name) => coreSlotKind(name) === 'panel' || isModuleSlot(name),
  );
}

const ACTION_FIELDS = ['label', 'icon', 'when', 'requires', 'call'] as const;
const REQUIRED_ACTION_FIELDS = ['label', 'call'] as const;

function isModuleLocalPath(call: string): boolean {
  return MODULE_LOCAL_PATH.test(call) && !call.includes('..');
}

function panelEntryProblems(slot: string, entry: UiEntry): string[] {
  const set = ACTION_FIELDS.filter((field) => entry[field] != null);
  if (set.length === 0) {
    return [];
  }
  return [
    `ui: "${entry.id}" in "${slot}" sets ${set.join(', ')}, which only an action takes: a panel entry is its id alone`,
  ];
}

function actionEntryProblems(slot: string, entry: UiEntry): string[] {
  const problems = REQUIRED_ACTION_FIELDS.filter((field) => entry[field] == null).map(
    (field) => `ui: the action "${entry.id}" in "${slot}" has no ${field}`,
  );
  if (entry.call != null && !isModuleLocalPath(entry.call)) {
    problems.push(
      `ui: the action "${entry.id}" calls "${entry.call}", which is not a path of its own module: start it with one /, with no query, no # and no ..`,
    );
  }
  return problems;
}

const ENTRY_PROBLEMS: Record<SlotKind, (slot: string, entry: UiEntry) => string[]> = {
  panel: panelEntryProblems,
  action: actionEntryProblems,
};

function openedSlot(name: string, lookup: SlotLookup | undefined): OpenedSlot {
  const kind = coreSlotKind(name);
  if (kind !== null) {
    return { kind };
  }
  if (!isModuleSlot(name)) {
    return { problem: `ui: "${name}" is not a slot the core opens` };
  }
  return lookup ? lookup(name) : { kind: 'panel' };
}

function slotProblems(name: string, entries: readonly UiEntry[], lookup?: SlotLookup): string[] {
  const opened = openedSlot(name, lookup);
  if ('problem' in opened) {
    return [opened.problem];
  }
  const { kind } = opened;
  const count =
    kind === 'panel' && entries.length > 1
      ? [`ui: "${name}" takes one panel from a module, and lists ${entries.length}`]
      : [];
  return [...count, ...entries.flatMap((entry) => ENTRY_PROBLEMS[kind](name, entry))];
}

/** What a module's `ui` gets wrong, worded for its author: a slot nothing
 *  opens, a panel slot filled twice, an action's field on a panel entry, an
 *  action with no label or call or calling outside its module, and an id
 *  written twice. A slot a module opens is judged by `lookup`, and taken for a
 *  panel without one. */
export function uiProblems(ui: Ui, lookup?: SlotLookup): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const [name, entries] of Object.entries(ui)) {
    problems.push(...slotProblems(name, entries, lookup));
    for (const { id } of entries) {
      if (seen.has(id)) {
        problems.push(`ui: the id "${id}" is used twice`);
      }
      seen.add(id);
    }
  }
  return problems;
}
