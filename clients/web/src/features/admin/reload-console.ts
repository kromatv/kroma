import { forgetShell } from '#web/shared/lib/device/app-shell';

/** Loads the page again from this server, in the build it serves now and without
 *  its search, so the restart an address asked for is not asked a second time. */
export async function reloadConsole(): Promise<void> {
  const { origin, pathname } = globalThis.location;
  await forgetShell().catch(() => undefined);
  globalThis.location.assign(`${origin}${pathname}`);
}
