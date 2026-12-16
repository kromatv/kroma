import { ItemId, ShowId } from '@kromatv/client/media';
import type { Treatment } from '@kromatv/client/pipeline';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '#web/shared/lib/providers/auth';
import { useLater } from '#web/shared/lib/use-later.hook';

type Subject = Readonly<{ kind: 'item' | 'show'; id: string }>;

const BUSY = new Set(['running', 'pending']);

/** Whether the pipeline is still working on a treatment. */
export const isBusy = (treatment: Treatment) => BUSY.has(treatment.status);

/** How far the pipeline has come with a film or a show, polled while a
 * treatment is under way, or null until it is known or while `enabled` is off.
 * `refresh` reads it again shortly after a change, and `reprocess` sends the
 * title through the pipeline again. */
export function useTreatments({ kind, id, enabled }: Subject & Readonly<{ enabled: boolean }>) {
  const { client } = useAuth();
  const queryClient = useQueryClient();
  const later = useLater();
  const queryKey = ['treatments', kind, id] as const;
  const { data = null } = useQuery({
    queryKey,
    queryFn: async (): Promise<Treatment[]> => {
      const r = await (kind === 'show'
        ? client.pipeline.show(ShowId.parse(id))
        : client.pipeline.item(ItemId.parse(id)));
      return r.treatments;
    },
    enabled,
    refetchInterval: (query) => (query.state.data?.some(isBusy) ? 3000 : false),
  });
  const refresh = () => {
    later(() => void queryClient.invalidateQueries({ queryKey }), 1500);
  };
  const reprocess = () => {
    const subject = kind === 'show' ? ShowId.parse(id) : ItemId.parse(id);
    void client.pipeline.reprocessSubject(kind, subject).then(refresh, () => {});
  };
  return { treatments: data, refresh, reprocess };
}
