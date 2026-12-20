import type { PhysicalOrientation } from './physical-orientation';

/** Whether the player fills the screen: never on a folded screen, which splits
 *  around its fold instead; otherwise as last `requested`, and until then
 *  whenever a phone's screen lies on its side, a foldable's wide inner screen
 *  included. A tablet or a Mac starts inline. */
export function wantsFullscreen({
  folded,
  requested,
  largeScreen,
  landscape,
}: Readonly<{
  folded: boolean;
  requested: boolean | null;
  largeScreen: boolean;
  landscape: boolean;
}>): boolean {
  if (folded) {
    return false;
  }
  return requested ?? (!largeScreen && landscape);
}

/** Whether the screen lies on its side. A window that turns freely, or a phone
 *  whose posture is not known, shows it by its own shape; a window held upright
 *  by a lock shows it by how the phone is held. */
export function liesOnItsSide({
  turnsFreely,
  posture,
  landscape,
}: Readonly<{
  turnsFreely: boolean;
  posture: PhysicalOrientation | null;
  landscape: boolean;
}>): boolean {
  if (turnsFreely || posture === null) {
    return landscape;
  }
  return posture === 'landscape';
}
