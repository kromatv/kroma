/** Whether the player fills the screen: never on a folded screen, which splits
 *  around its fold instead; otherwise as last `requested`, and until then
 *  whenever a phone lies on its side. A tablet starts inline. */
export function wantsFullscreen({
  folded,
  requested,
  tablet,
  landscape,
}: Readonly<{
  folded: boolean;
  requested: boolean | null;
  tablet: boolean;
  landscape: boolean;
}>): boolean {
  if (folded) {
    return false;
  }
  return requested ?? (!tablet && landscape);
}
