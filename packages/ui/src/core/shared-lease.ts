const NOTHING = () => {};

/** One resource its holders share: `open` runs for the first of them, and what it
 *  answers for the last to let go. Letting go twice counts once. */
export function sharedLease(open: () => () => void): () => () => void {
  let holders = 0;
  let close = NOTHING;
  return () => {
    if (holders === 0) {
      close = open();
    }
    holders += 1;
    let held = true;
    return () => {
      if (!held) {
        return;
      }
      held = false;
      holders -= 1;
      if (holders === 0) {
        close();
      }
    };
  };
}
