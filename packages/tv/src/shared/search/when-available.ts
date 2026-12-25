/** Null when no shell registered the capability or its probe reports unavailable;
 * a throwing probe also counts as unavailable rather than taking the search
 * screen down. */
export function whenAvailable<T extends { available: () => boolean }>(
  capability: T | null = null,
): T | null {
  try {
    return capability?.available() ? capability : null;
  } catch {
    return null;
  }
}
