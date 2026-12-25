// Tab needs geometry, as reading order is a fact of the layout, not of the tree (see `focus-tab`).
// Native answers nothing: a remote has no Tab key.

/** The focused control's screen box, in the units the platform reports. */
export interface FocusBox {
  top: number;
  left: number;
  height: number;
}

export function createFocusProbe() {
  return { noteFocus: (_view: unknown) => {}, seq: () => 0, box: (): FocusBox | null => null };
}
