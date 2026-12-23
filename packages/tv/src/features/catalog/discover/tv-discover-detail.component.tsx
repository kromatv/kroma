import { ageRatingOf } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { FocusSlot, Text, useFocusNav } from '@kromatv/ui/kit';
import { CastRow } from '#tv/features/catalog/detail/cast-row.component';
import { TvDetailScaffold } from '#tv/features/catalog/detail/detail-scaffold.component';
import { DiscoverActions } from '#tv/features/catalog/discover/discover-actions.component';
import { discoverKind, discoverMeta } from '#tv/features/catalog/discover/discover-facts';
import {
  drawnEntry,
  useDiscoverDetail,
} from '#tv/features/catalog/discover/use-discover-detail.hook';
import { useClient, useNav, useParams } from '#tv/shared/navigation/router';

const STAGE_W = 1920;

export function TvDiscoverDetail() {
  const { entry } = useParams('discover');
  const t = useT();
  const nav = useNav();
  const client = useClient();
  const fiche = useDiscoverDetail(entry.kind, entry.tmdbId);
  useFocusNav({ onBack: nav.back });

  const detail = fiche.state === 'read' ? fiche.detail : null;
  const shown = drawnEntry(fiche, entry);

  return (
    <TvDetailScaffold
      id={String(entry.tmdbId)}
      kind={discoverKind(t, entry)}
      title={entry.title}
      backdrop={client.media.artwork.resolve(shown.backdropUrl ?? shown.posterUrl, STAGE_W)}
      rating={shown.rating}
      ageRating={ageRatingOf(detail)}
      meta={discoverMeta(t, entry, detail)}
      badge={null}
      overview={detail?.overview ?? entry.overview}
      actions={<DiscoverActions entry={entry} asked={shown} />}
    >
      {fiche.state === 'refused' ? (
        <Text variant="bodyTv" color="textMuted" mt={20}>
          {t('requests.ledgerFailed')}
        </Text>
      ) : null}

      <FocusSlot>
        <CastRow cast={detail?.cast} crew={detail?.crew} />
      </FocusSlot>
    </TvDetailScaffold>
  );
}
