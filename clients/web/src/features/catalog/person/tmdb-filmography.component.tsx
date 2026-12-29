import type { TmdbCredit } from '@kromatv/client/media';
import { creditRole, posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, lineBox, Text, type } from '@kromatv/ui/kit';
import { VirtualTileGrid } from '#web/features/catalog/virtual-tile-grid.component';
import { Image } from '#web/shared/ui';
import type { PosterAction } from '#web/shared/ui/posters/poster-action-bar.component';
import { PosterTile } from '#web/shared/ui/posters/poster-tile.component';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

const NO_ACTIONS: readonly PosterAction[] = [];

const CAPTION_GAP = 8;

const TITLE_LINES = 2;

const CAPTION =
  CAPTION_GAP * 2 +
  lineBox(Number(type.label.lineHeight), TITLE_LINES, 1) +
  lineBox(Number(type.meta.lineHeight), 1, 1);

const artOf = (credit: Readonly<TmdbCredit>) => () => (
  <Image src={credit.posterUrl ?? null} alt={credit.title} fit="cover" fill />
);

function CreditCaption({ credit }: Readonly<{ credit: TmdbCredit }>) {
  const role = creditRole(useT(), credit);
  return (
    <Box mt={CAPTION_GAP} gap={CAPTION_GAP}>
      <Text variant="label" lines={TITLE_LINES}>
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

function CreditTile({ credit, width }: Readonly<{ credit: TmdbCredit; width: number }>) {
  const [from, to] = posterColors(String(credit.tmdbId));
  return (
    <PosterTile
      label={credit.title}
      asChild
      width={width}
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

const creditKey = ({ mediaType, tmdbId }: TmdbCredit) => `${mediaType}-${tmdbId}`;

const creditTile = (credit: TmdbCredit, width: number) => (
  <CreditTile credit={credit} width={width} />
);

/** A person's TMDB credits that the library does not hold, as poster tiles
 *  that open each title's discover page. */
export function TmdbFilmography({ credits }: Readonly<{ credits: readonly TmdbCredit[] }>) {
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
      <VirtualTileGrid data={credits} keyOf={creditKey} renderItem={creditTile} under={CAPTION} />
    </section>
  );
}
