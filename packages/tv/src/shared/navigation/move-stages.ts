import type { NavStack, StackEntry } from './nav-stack';

/** How long the picture of a title takes to fill the television, in ms. */
export const GROW_MS = 460;

/** How long that picture then takes to give way to the page under it, in ms. */
export const REVEAL_MS = 280;

/** How long the picture of a title takes to go back to its tile, in ms. */
export const SHRINK_MS = 400;

/** How long the picture takes to cover the page of its title, before it leaves, in ms. */
export const COVER_MS = 110;

/** How long the picture takes to be on its way before the next screen is drawn, in ms. */
const LEAVING_MS = 60;

/** What React draws of a history: the screen on the television, and the one it takes the place of,
 *  drawn until the move is over, as taking a screen down holds a television up. While the top of
 *  the stack is not in front yet, it is made ready unseen. */
export interface Scene {
  stack: NavStack;
  front: StackEntry;
  left: StackEntry | null;
}

/** `stack` with its top on the television, and nothing else. */
export const settled = (stack: NavStack): Scene => ({ stack, front: stack.top, left: null });

export type Draw = (scene: Scene) => void;

/** A move from one screen to the top of `stack`, and who draws it. */
export interface Trip {
  from: StackEntry;
  stack: NavStack;
  draw: Draw;
}

export interface Stages {
  /** The picture of a title fills the television, over the page being made ready. */
  grow: (trip: Trip) => void;
  /** It goes back to its tile, over the page it left. */
  shrink: (trip: Trip) => void;
  /** React has drawn `scene`. */
  drew: Draw;
}

/** Hands the scenes of a move over one after the other, for as long as `isAsked` says that nobody
 *  has asked for another screen since. */
export function createStages(isAsked: (stack: NavStack) => boolean): Stages {
  let onDrawn: Draw | null = null;

  const show = ({ draw }: Trip, scene: Scene, ms: number) =>
    setTimeout(() => (isAsked(scene.stack) ? draw(scene) : undefined), ms);

  const grow = (trip: Trip) => {
    const { stack, from } = trip;
    const lands = performance.now() + GROW_MS;
    onDrawn = ({ stack: drawn, front }) => {
      if (drawn === stack && front === from) {
        show(trip, { stack, front: stack.top, left: from }, lands - performance.now());
      } else {
        onDrawn = null;
        show(trip, settled(stack), REVEAL_MS);
      }
    };
    show(trip, { stack, front: from, left: null }, LEAVING_MS);
  };

  const shrink = (trip: Trip) => {
    const { stack, from } = trip;
    onDrawn = () => {
      onDrawn = null;
      show(trip, settled(stack), SHRINK_MS);
    };
    show(trip, { stack, front: stack.top, left: from }, COVER_MS);
  };

  return { grow, shrink, drew: (scene) => onDrawn?.(scene) };
}
