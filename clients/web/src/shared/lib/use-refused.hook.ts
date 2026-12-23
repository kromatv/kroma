import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';

/** Tells the reader, in a toast, why the server refused what they asked. */
export function useRefused() {
  const t = useT();
  return (error: unknown) => {
    toast({ message: apiErrorText(error, t('error.serverBody')), icon: 'alert-triangle' });
  };
}
