interface TizenApplication {
  getCurrentApplication(): { exit(): void };
}

function tizenApplication(): TizenApplication | undefined {
  return (globalThis as { tizen?: { application?: TizenApplication } }).tizen?.application;
}

interface PalmSystem {
  platformBack?(): void;
}

function palmSystem(): PalmSystem | undefined {
  return (globalThis as { PalmSystem?: PalmSystem }).PalmSystem;
}

/** Back on the first screen leaves the app wherever the shell hands the app a
 * way out: Tizen's application exit (Samsung's key policy), or webOS's platform
 * Back, which the app owes the TV because `disableBackHistoryAPI` routes Back to it. */
export function canExitOnBack(): boolean {
  return tizenApplication() != null || palmSystem()?.platformBack != null;
}

/** Whether the app owes the viewer a question before it closes. Samsung's key
 * policy puts that prompt on the application; webOS's platform Back raises LG's
 * own, so asking there would ask twice. */
export function exitNeedsConfirm(): boolean {
  return tizenApplication() != null;
}

/** Leave the app from its first screen: Tizen closes the application, webOS asks
 * whether to exit (webOS 6 and later) or returns to the Home launcher. */
export function exitOnBack(): void {
  const tizen = tizenApplication();
  if (tizen) {
    tizen.getCurrentApplication().exit();
  } else {
    palmSystem()?.platformBack?.();
  }
}
