import { useT } from '@kromatv/ui';
import { isSpecials } from '#admin/features/monitoring/monitoring-model';

/** A season's name: its number, or the specials TMDB files as season 0. */
export function useSeasonName(): (season: number) => string {
  const t = useT();
  return (season) =>
    isSpecials(season)
      ? t('monitoring.seasonSpecials')
      : t('monitoring.seasonLabel', { number: season });
}
