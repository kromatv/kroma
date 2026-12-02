import type { SlotLookup } from '../manifest/ui.ts';
import { type PointsFile, type SlotContract, splitPoint } from './file.ts';
import { typeScriptOf } from './typescript.ts';

type Pins = ReadonlyMap<string, PointsFile>;

interface Opened {
  file: PointsFile;
  slot: SlotContract;
}

function openedIn(pins: Pins, name: string): Opened | null {
  const { definer, local } = splitPoint(name);
  const file = pins.get(definer);
  const slot = file?.slots?.[local];
  return file && slot ? { file, slot } : null;
}

function unopenedProblem(name: string, pins: Pins, moduleId: string): string {
  const { definer, local } = splitPoint(name);
  const contract = `points/${definer}.json`;
  if (pins.has(definer) || definer === moduleId) {
    return `ui: "${name}": ${contract} opens no slot ${local}`;
  }
  return `ui: "${name}": no ${contract}, the contract that opens it; run \`kroma point add ${definer}\``;
}

/** Judges a slot a module opens by the contracts `moduleId` holds, `pins` by
 *  definer, its own included: the kind the definer's contract gives it, or
 *  why the module cannot fill it. */
export function slotLookup(pins: Pins, moduleId: string): SlotLookup {
  return (name) => {
    const opened = openedIn(pins, name);
    return opened ? { kind: opened.slot.kind } : { problem: unopenedProblem(name, pins, moduleId) };
  };
}

/** The TypeScript of the props a slot a module opens hands each component,
 *  from the definer's contract in `pins`, or `null` when none opens it. */
export function slotPropsType(pins: Pins, name: string): string | null {
  const opened = openedIn(pins, name);
  return opened ? typeScriptOf(opened.file.types, opened.slot.props) : null;
}
