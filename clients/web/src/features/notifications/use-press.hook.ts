import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type Press, pressNotification } from '#web/features/notifications/press-notification';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { useRefused } from '#web/shared/lib/use-refused.hook';

/** Presses a row's button with this tab's session, and says a refusal in a
 *  notice. Resolves where a link button goes, once the server answered. */
export function usePress(): (press: Press) => Promise<string | undefined> {
  const runtime = useWebRuntime();
  const queryClient = useQueryClient();
  const refused = useRefused();
  return async (press) => {
    try {
      return await pressNotification(runtime, queryClient, press);
    } catch (error) {
      refused(error);
      return undefined;
    }
  };
}

/** A press that reached this tab from outside the page, pressed like one in
 *  the drawer, after which the tab goes where a link button answered. */
export function usePressFlow(): (press: Press) => Promise<void> {
  const press = usePress();
  const navigate = useNavigate();
  return async (one) => {
    const href = await press(one);
    if (href) {
      await navigate({ href });
    }
  };
}
