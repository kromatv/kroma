/** Loads the page again from this server, without its search, so the restart
 *  an address asked for is not asked a second time. */
export function reloadConsole() {
  const { origin, pathname } = globalThis.location;
  globalThis.location.assign(`${origin}${pathname}`);
}
