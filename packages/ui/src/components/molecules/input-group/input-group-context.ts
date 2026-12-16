// What the shell tells its parts.

import { createContext, useContext } from 'react';
import type { ControlMetrics, ControlSize } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';

/** Where an addon sits: `inline` is the control's own row, `block` is a bar
 *  above or below it. */
type AddonAlign = 'inline-start' | 'inline-end' | 'block-start' | 'block-end';

interface InputGroupContext {
  /** The shell's name, worn by the entry as well: the shell is what a reader
   *  meets, but the entry is what focus lands on. */
  label: string;
  /** The shell's size, handed to the controls the parts wrap. */
  size: ControlSize | undefined;
  metrics: ControlMetrics;
  invalid: boolean;
  /** The padding the control draws itself, zero where an addon holds it. */
  padStart: number;
  padEnd: number;
  /** Told by the control, painted by the shell. */
  onFocusChange: (focused: boolean) => void;
  /** Registered by the control so a press on the padding types into it. */
  registerFocus: (focus: () => void) => void;
  focusControl: () => void;
}

const [Context, useInputGroup] = partContext<InputGroupContext>('InputGroup.Root');

/** What an addon tells each control inside it: the side, and whether the
 *  control sits at the addon's outer edge (only that one pulls in). */
interface AddonSlot {
  align: AddonAlign;
  edge: boolean;
}

const AddonContext = createContext<AddonSlot | null>(null);

function useAddonSlot(): AddonSlot | null {
  return useContext(AddonContext);
}

/** How far a control inside the shell sits from its edge. */
const INSET = 6;

export type { AddonAlign, AddonSlot, InputGroupContext };
export { AddonContext, Context, INSET, useAddonSlot, useInputGroup };
