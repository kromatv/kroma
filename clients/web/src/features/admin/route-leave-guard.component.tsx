import type { LeaveGuardProps } from '@kromatv/admin';
import { useBlocker } from '@tanstack/react-router';

/** Holds the person on a console page with changes not saved yet: a route
 *  change waits on `ask`, and closing or reloading the tab asks the browser's
 *  own question. */
export function RouteLeaveGuard({ unsaved, ask }: Readonly<LeaveGuardProps>) {
  useBlocker({
    disabled: !unsaved,
    shouldBlockFn: ({ current, next }) =>
      next.pathname !== current.pathname && ask().then((leave) => !leave),
    enableBeforeUnload: unsaved,
  });
  return null;
}
