import { hasPermission } from '@kromatv/client/accounts';
import { ItemId, ShowId } from '@kromatv/client/media';
import type { Treatment } from '@kromatv/client/pipeline';
import { Box, classes, useStyles } from '@kromatv/ui/kit';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { TitleActions } from '#web/features/catalog/title-actions.component';
import type { TitleShown } from '#web/features/catalog/title-shown';
import { TreatmentsStatus } from '#web/features/catalog/treatments-status.component';
import { useAuth } from '#web/shared/lib/auth';
import { useLater } from '#web/shared/lib/use-later.hook';
import { useWebRuntime } from '#web/shared/lib/web-runtime';
import { page } from '#web/shared/ui';

type Kind = 'item' | 'show';

type Props = Readonly<{
  kind: Kind;
  id: string;
  title: string;
  shown: TitleShown;
  seasons: readonly number[];
}>;

const BUSY = new Set(['running', 'pending']);

function useTreatments({
  kind,
  id,
  enabled,
}: Readonly<{ kind: Kind; id: string; enabled: boolean }>) {
  const { client } = useWebRuntime();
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
    refetchInterval: (query) => (query.state.data?.some((x) => BUSY.has(x.status)) ? 3000 : false),
  });
  const refresh = () => {
    later(() => void queryClient.invalidateQueries({ queryKey }), 1500);
  };
  return { treatments: data, refresh };
}

/** The line under a title's hero for the people who look after the library:
 * how far the pipeline has come with it (`settings.manage`) and the menu that
 * changes it (`library.manage`). Nothing for anyone else; with `settings.manage`
 * it waits for the treatments, so the line does not appear empty first. */
export function TitleToolbar({ kind, id, title, shown, seasons }: Props) {
  const pageScoped = useStyles(page);
  const { user } = useAuth();
  const admin = !!user && hasPermission(user, 'settings.manage');
  const library = !!user && hasPermission(user, 'library.manage');
  const { treatments, refresh } = useTreatments({ kind, id, enabled: admin });
  if (!(admin || library) || (admin && !treatments)) {
    return null;
  }
  return (
    <div className={classes(pageScoped.gutter)}>
      <Box row wrap align="center" gap={8} mt={24}>
        {treatments ? (
          <TreatmentsStatus kind={kind} id={id} treatments={treatments} onChanged={refresh} />
        ) : null}
        <TitleActions
          kind={kind}
          id={id}
          title={title}
          shown={shown}
          seasons={seasons}
          onChanged={refresh}
        />
      </Box>
    </div>
  );
}
