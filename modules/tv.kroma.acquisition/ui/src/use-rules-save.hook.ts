import { toast } from '@kromatv/ui/kit';
import { useAttempt } from './use-attempt.hook';

export interface AfterSave {
  onSaved: () => Promise<void>;
  onClose?: () => void;
}

/** Sends a change to the rules, then reads them again. `notice` is what a toast
 *  says once that is done, just before `onClose`. */
export function useRulesSave({ onSaved, onClose }: AfterSave) {
  const { busy, error, attempt } = useAttempt();
  const save = (send: () => Promise<unknown>, notice?: string) =>
    attempt(async () => {
      await send();
      await onSaved();
      if (notice) {
        toast({ message: notice, tone: 'success' });
      }
      onClose?.();
    });
  return { busy, error, save };
}
