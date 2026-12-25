// One physical OK must not also press what the next screen focuses, through the remote's repeat or
// a bounce. Presses are ignored for a short window after a screen mounts. At the app's root, so it
// survives the change of screen.

/** Default window, in milliseconds. */
export const PRESS_GUARD_MS = 300;

/** The guard survives screen transitions within its owning app root. */
export function createPressGuard() {
  let guardedUntil = 0;
  return {
    armPressGuard: (ms = PRESS_GUARD_MS) => {
      guardedUntil = Date.now() + ms;
    },
    pressGuardActive: () => Date.now() < guardedUntil,
    clearPressGuard: () => {
      guardedUntil = 0;
    },
  };
}
