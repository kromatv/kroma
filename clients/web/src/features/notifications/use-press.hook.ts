import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type Press, pressNotification } from '#web/features/notifications/press-notification';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** What a press does on this page: a link button closes the drawer and goes
 *  where the server answered, a refusal is said in a notice. */
export function usePressFlow(): (press: Press, onNavigate?: () => void) => Promise<void> {
  const runtime = useWebRuntime();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const t = useT();
  return async (press, onNavigate) => {
    try {
      const href = await pressNotification(runtime, queryClient, press);
      if (href) {
        onNavigate?.();
        await navigate({ href });
      }
    } catch (error) {
      toast({ message: apiErrorText(error, t('error.serverBody')), icon: 'alert-triangle' });
    }
  };
}
