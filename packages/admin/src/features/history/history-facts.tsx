import type { PlayEntry } from '@kromatv/client/admin';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';
import { type TitleLines, titlePage, watchedTime } from '#admin/features/history/history-columns';
import { AdminLink } from '#admin/shared/platform/admin-platform';

/** What a fact the log does not hold reads as. */
export const ABSENT = '-';

export interface CellProps {
  play: PlayEntry;
}

/** A title over the detail that settles which one it is. */
export function TitleFace({ lead, detail }: Readonly<TitleLines>) {
  return (
    <Box minW={0}>
      <Text variant="meta" lines={1}>
        {lead}
      </Text>
      {detail ? (
        <Text variant="meta" color="textDim" lines={1}>
          {detail}
        </Text>
      ) : null}
    </Box>
  );
}

/** What played it: the player, or the server an import took it from. */
export function usePlayer(play: PlayEntry): string {
  const t = useT();
  const server = play.importedFrom?.name;
  if (!play.importedFrom) {
    return play.player ?? ABSENT;
  }
  return server ? t('admin.historyFrom', { name: server }) : t('admin.historyFromUnnamed');
}

/** How long a play lasted, and whether that is only its title's runtime. */
export function WatchedCell({ play }: Readonly<CellProps>) {
  const t = useT();
  const fmt = useFormat();
  const time = watchedTime(play);
  if (time.kind === 'unknown') {
    return (
      <Text variant="meta" color="textDim" lines={1}>
        {t('admin.historyUnknown')}
      </Text>
    );
  }
  return (
    <TitleFace
      lead={fmt.duration(time.ms)}
      detail={time.kind === 'runtime' ? t('admin.historyRuntime') : null}
    />
  );
}

type PlayLinkProps = CellProps & Pick<ComponentProps<typeof AdminLink>, 'children'>;

/** Makes its row lead to the title's page, where the catalog still has one. */
export function PlayLink({ play, children }: Readonly<PlayLinkProps>) {
  const goes = titlePage(play);
  if (!goes) {
    return children;
  }
  return (
    <AdminLink to={goes.page === 'show' ? '/shows/$id' : '/movies/$id'} params={{ id: goes.id }}>
      {children}
    </AdminLink>
  );
}
