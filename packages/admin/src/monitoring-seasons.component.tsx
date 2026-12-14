import type { LedgerSeason } from '@kromatv/client/requests';
import { useT } from '@kromatv/ui';
import { Box, Text } from '@kromatv/ui/kit';
import { EmptyCard } from '#admin/empty-card.component';
import { SeasonCard, type SeasonCardProps } from '#admin/monitoring-season-card.component';
import { seasonToOpen } from '#admin/monitoring-model';

type SeasonListProps = Omit<SeasonCardProps, 'season' | 'defaultOpen'> & {
  seasons: readonly LedgerSeason[];
};

export function SeasonList({ seasons, ...card }: Readonly<SeasonListProps>) {
  const t = useT();
  if (seasons.length === 0) {
    return <EmptyCard icon="list" title={t('monitoring.noSeasons')} />;
  }
  const opened = seasonToOpen(seasons);
  return (
    <Box gap={10}>
      {card.followed ? null : (
        <Text variant="meta" color="textDim">
          {t('monitoring.seasonsLocked')}
        </Text>
      )}
      {seasons.map((season) => (
        <SeasonCard
          key={season.season}
          {...card}
          season={season}
          defaultOpen={season.season === opened}
        />
      ))}
    </Box>
  );
}
