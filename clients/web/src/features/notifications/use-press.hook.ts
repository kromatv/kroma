import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type Press, pressNotification } from '#web/features/notifications/press-notification';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** Presses a row's button with this tab's session, and says a refusal in a
 *  notice. Resolves where a link button goes, once the server answered. */
export function usePress(): (press: Press) => Promise<string | undefined> {
  const runtime = useWebRuntime();
  const queryClient = useQueryClient();
  const t = useT();
  return async (press) => {
    try {
      return await pressNotification(runtime, queryClient, press);
    } catch (error) {
      toast({ message: apiErrorText(error, t('error.serverBody')), icon: 'alert-triangle' });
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
