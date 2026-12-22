const ROOM_UNDER_BAR = 8;
const NO_BAR = 72;

/** How far down the window a `position: sticky` element docks. */
export function dockTop(el: HTMLElement): number {
  return Number.parseFloat(getComputedStyle(el).top) || 0;
}

/** How far down the window the grid starts under the docked `bar`, with some
 * room between the two: where a row the page jumps to lands. */
export function underBar(bar: HTMLElement | null): number {
  return bar ? dockTop(bar) + bar.getBoundingClientRect().height + ROOM_UNDER_BAR : NO_BAR;
}
