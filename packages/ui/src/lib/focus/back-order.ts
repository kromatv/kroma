import type { FocusNavHandlers } from './focus-types';

/** One mounted `useFocusNav`, in the order Back is offered: the newest first. */
export interface BackSlot {
  onBack: FocusNavHandlers['onBack'];
}

const slots: BackSlot[] = [];

/** Puts `slot` above every slot already held, and returns what takes it out. */
export function holdBackSlot(slot: BackSlot): () => void {
  slots.push(slot);
  return () => {
    const at = slots.indexOf(slot);
    if (at !== -1) {
      slots.splice(at, 1);
    }
  };
}

/** Whether `slot` is the newest one held, the one that offers each Back. */
export function isNewestBackSlot(slot: BackSlot): boolean {
  return slots[slots.length - 1] === slot;
}

/** Offers Back to each slot from the newest down, and stops at the first that
 *  takes it. `false` when none did. A slot without a handler takes it. */
export function offerBack(): false | undefined {
  for (let at = slots.length - 1; at >= 0; at -= 1) {
    if (slots[at]?.onBack?.() !== false) {
      return undefined;
    }
  }
  return false;
}
