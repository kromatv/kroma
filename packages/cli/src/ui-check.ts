import type { Layout } from '@kromatv/i18n-tools';
import {
  compareRaw,
  coreSlotKind,
  floorOf,
  type Manifest,
  type SlotLookup,
  type Ui,
  uiProblems,
} from '@kromatv/registry';
import { type Catalogs, catalogsLacking } from './catalogs-lacking';

/** The first server whose web client reads a module's slots as `ui` declares
 *  them: one before it reads only the list a bundle used to hand it. */
export const UI_SERVER_FLOOR = '0.1.40';

function floorProblem(manifest: Manifest): string | null {
  const range = manifest.engines?.server;
  const floor = range ? floorOf(range) : null;
  if (floor !== null && compareRaw(floor, UI_SERVER_FLOOR) >= 0) {
    return null;
  }
  return `${manifest.id}: declares ui, whose slots a server before ${UI_SERVER_FLOOR} cannot draw: set engines.server to ">=${UI_SERVER_FLOOR}"`;
}

/** What a module's `ui` gets wrong, as `uiProblems` words it with `lookup`
 *  judging the slots modules open, and a server floor too low to draw it. */
export function uiCheckProblems(manifest: Manifest, lookup?: SlotLookup): string[] {
  if (!manifest.ui) {
    return [];
  }
  const problems = uiProblems(manifest.ui, lookup).map((problem) => `${manifest.id}: ${problem}`);
  const floor = floorProblem(manifest);
  return floor === null ? problems : [...problems, floor];
}

function actionLabels(ui: Ui | null | undefined): { id: string; label: string }[] {
  return Object.entries(ui ?? {})
    .filter(([slot]) => coreSlotKind(slot) === 'action')
    .flatMap(([, entries]) =>
      entries.flatMap(({ id, label }) => (label == null ? [] : [{ id, label }])),
    );
}

/** The labels a module's actions name that its catalogs have no words for,
 *  held as a notification's keys are: by the English catalog where the module
 *  ships one. `layout` is how the module keeps its catalogs. */
export function actionLabelProblems(
  manifest: Manifest,
  catalogs: Catalogs,
  layout: Layout = 'flat',
): string[] {
  const labels = actionLabels(manifest.ui);
  if (labels.length === 0) {
    return [];
  }
  if (Object.keys(catalogs).length === 0) {
    return [`${manifest.id}: declares ui actions but ships no locales`];
  }
  return labels.flatMap(({ id, label }) =>
    catalogsLacking(catalogs, label, layout).map(
      (where) => `${manifest.id}: ui: the action "${id}" names "${label}", which ${where} lacks`,
    ),
  );
}
