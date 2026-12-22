import { apiErrorText } from '@kromatv/client';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import { useMounted } from '#web/shared/lib/use-mounted.hook';

/** Tells the person why the server refused what they asked, in its own words or
 * in those of `fallback`. A refusal that comes once they have left is dropped. */
export function useRefusalNotice(
  fallback: MessageKey = 'error.serverBody',
): (error: unknown) => void {
  const t = useT();
  const isMounted = useMounted();
  return (error) => {
    if (isMounted()) {
      toast({ message: apiErrorText(error, t(fallback)), icon: 'alert-triangle' });
    }
  };
}
