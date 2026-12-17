import type { TmdbCredit } from '@kromatv/client/media';
import { creditRole, posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, classes, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Image } from '#web/shared/ui';
import type { PosterAction } from '#web/shared/ui/posters/poster-action-bar.component';
import { PosterTile } from '#web/shared/ui/posters/poster-tile.component';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

const NO_ACTIONS: readonly PosterAction[] = [];

const sDefinition = styles({
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 20 },
});

const artOf = (credit: Readonly<TmdbCredit>) => () => (
  <Image src={credit.posterUrl ?? null} alt={credit.title} fit="cover" fill />
);

function CreditCaption({ credit }: Readonly<{ credit: TmdbCredit }>) {
  const role = creditRole(useT(), credit);
  return (
    <Box mt={8} gap={8}>
      <Text variant="label" lines={2}>
        {credit.title}
      </Text>
      <Box row align="center" gap={6}>
        {credit.year ? (
          <Text variant="meta" color="textDim">
            {credit.year}
          </Text>
        ) : null}
        {role ? (
          <Text variant="meta" color="textMuted" lines={1}>
            · {role}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}

function CreditTile({ credit }: Readonly<{ credit: TmdbCredit }>) {
  const [from, to] = posterColors(String(credit.tmdbId));
  return (
    <PosterTile
      label={credit.title}
      asChild
      background={`linear-gradient(158deg, ${from} 0%, ${to} 70%)`}
      actions={NO_ACTIONS}
      art={artOf(credit)}
      footer={<CreditCaption credit={credit} />}
    >
      <RouteLink
        to="/discover/$type/$tmdbId"
        params={{
          type: credit.mediaType === 'tv' ? 'tv' : 'movie',
          tmdbId: String(credit.tmdbId),
        }}
      />
    </PosterTile>
  );
}

/** A person's TMDB credits that the library does not hold, as poster tiles
 *  that open each title's discover page. */
export function TmdbFilmography({ credits }: Readonly<{ credits: readonly TmdbCredit[] }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  return (
    <section>
      <Box mb={20}>
        <Text variant="h2" mb={4}>
          {t('person.filmography')}
        </Text>
        <Text variant="meta" color="textMuted">
          {t('person.filmographyHint')}
        </Text>
      </Box>
      <div className={classes(s.grid)}>
        {credits.map((credit) => (
          <CreditTile key={`${credit.mediaType}-${credit.tmdbId}`} credit={credit} />
        ))}
      </div>
    </section>
  );
}
