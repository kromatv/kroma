import type { Season, ShowDetail } from '@kromatv/client/media';
import type { TitleCredits } from '@kromatv/core';

/** The credits of a series page: who plays in the season on screen where the
 * server knows it, else in the whole series, and who made the series. */
export function creditsOnScreen({
  detail,
  season,
}: {
  detail: ShowDetail | null;
  season: Season | null;
}): TitleCredits {
  const whole = detail?.show.metadata;
  return { cast: season?.cast?.length ? season.cast : whole?.cast, crew: whole?.crew };
}
