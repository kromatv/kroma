export interface Edit {
  from: string;
  to: string;
}

export interface Frame {
  /** What stands in the place of the edit now. */
  text: string;
  isWriting: boolean;
  /** Whether KROMA shows the edit. */
  isShown: boolean;
}

const BEFORE = 14;
const SAVING = 7;
const AFTER = 34;

/** How many frames an edit is played in. */
export function framesOf({ from, to }: Edit): number {
  return BEFORE + from.length + to.length + SAVING + AFTER;
}

/** The edit at one frame: the old words, erased, the new ones, then KROMA with them. */
export function frameAt({ from, to }: Edit, frame: number): Frame {
  const erased = frame - BEFORE;
  if (erased < 0) {
    return { text: from, isWriting: false, isShown: false };
  }
  if (erased < from.length) {
    return { text: from.slice(0, from.length - erased), isWriting: true, isShown: false };
  }
  const written = erased - from.length;
  return {
    text: to.slice(0, written),
    isWriting: written < to.length,
    isShown: written >= to.length + SAVING,
  };
}
