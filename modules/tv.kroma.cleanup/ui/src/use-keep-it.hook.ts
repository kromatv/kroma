import { toast } from '@kromatv/ui/kit';
import { useEffect } from 'react';
import { type KeepBody, useKeep } from './api.gen';
import { useRefresh } from './use-refresh.hook';

/** Marks a film, a show, a season or an episode to keep, which takes it off
 *  the list, and says when it could not. */
export function useKeepIt(): (body: KeepBody) => Promise<void> {
  const keep = useKeep();
  const refresh = useRefresh();
  const { error } = keep;
  useEffect(() => {
    if (error) {
      toast({ message: error, icon: 'alert-triangle' });
    }
  }, [error]);
  return async (body) => {
    await keep.run(body);
    await refresh();
  };
}
