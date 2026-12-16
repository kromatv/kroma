import { type DiscoverEntry, tmdbKindOf } from '@kromatv/client/discovery';
import type { SubjectId } from '@kromatv/client/media';
import type { RequestStatus } from '@kromatv/client/requests';
import { posterColors, sizedImageUrl } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Img, rhythm, Text } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { imageUrl } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useMyList } from '#web/shared/lib/providers/mylist';
import { savedTitleId } from '#web/shared/lib/catalog/saved-title-id';
import { useWatched } from '#web/shared/lib/providers/watched';
import type { PosterAction } from '#web/shared/ui/posters/poster-action-bar.component';
import { PosterTile } from '#web/shared/ui/posters/poster-tile.component';
import { RequestStatusChip } from '#web/shared/ui/requests/request-status-chip.component';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';
import { TileCaption } from '#web/shared/ui/posters/tile-caption.component';

function detailLink(entry: DiscoverEntry, owned: boolean): ReactNode {
  if (owned) {
    return (
      <RouteLink
        to={entry.kind === 'show' ? '/shows/$id' : '/movies/$id'}
        params={{ id: entry.localId ?? '' }}
      />
    );
  }
  return (
    <RouteLink
      to="/discover/$type/$tmdbId"
      params={{ type: tmdbKindOf(entry.kind), tmdbId: String(entry.tmdbId) }}
    />
  );
}

function statusChip(entry: DiscoverEntry, owned: boolean, status: RequestStatus | null): ReactNode {
  if (owned) {
    return <RequestStatusChip status="available" size="card" />;
  }
  if (!status) {
    return null;
  }
  return <RequestStatusChip status={status} size="card" progress={entry.requestProgress} />;
}

interface TileToggles {
  listId: SubjectId | null;
  canRequest: boolean;
  requesting: boolean;
  bookmarked: boolean;
  seen: boolean;
  onRequest: () => void;
  onToggleList: (id: SubjectId) => void;
  onToggleWatched: (id: SubjectId) => void;
}

function cardActions(t: Translate, toggles: Readonly<TileToggles>): PosterAction[] {
  const { listId, bookmarked, seen } = toggles;
  const actions: PosterAction[] = [];
  if (toggles.canRequest) {
    actions.push({
      key: 'request',
      icon: 'download',
      label: t('discover.request'),
      disabled: toggles.requesting,
      onSelect: toggles.onRequest,
    });
  }
  if (listId) {
    actions.push(
      {
        key: 'list',
        icon: bookmarked ? 'bookmark-filled' : 'bookmark',
        label: t(bookmarked ? 'content.removeFromList' : 'content.addToList'),
        active: bookmarked,
        onSelect: () => toggles.onToggleList(listId),
      },
      {
        key: 'watched',
        icon: 'eye',
        label: t(seen ? 'content.markUnwatched' : 'content.markWatched'),
        active: seen,
        onSelect: () => toggles.onToggleWatched(listId),
      },
    );
  }
  return actions;
}

export function DiscoverCard({ entry, width }: Readonly<{ entry: DiscoverEntry; width?: number }>) {
  const t = useT();
  const { client } = useAuth();
  const { isWatched, toggleWatched } = useWatched();
  const { inList, toggle: toggleMyList } = useMyList();
  const [imgOk, setImgOk] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [optimisticStatus, setOptimisticStatus] = useState(entry.requestStatus);
  const [c1, c2] = posterColors(String(entry.tmdbId));
  const poster = sizedImageUrl(imageUrl(entry.posterUrl), width ?? rhythm.cardWidth);
  const showImg = Boolean(poster) && imgOk;
  const owned = Boolean(entry.inLibrary && entry.localId);
  const listId = savedTitleId(entry.kind, owned ? entry.localId : null, entry.tmdbId);
  const tint = `linear-gradient(158deg, ${c1} 0%, ${c2} 70%)`;

  const request = () => {
    setRequesting(true);
    client.requests
      .create({ kind: entry.kind, tmdbId: entry.tmdbId, seasons: null })
      .then((req) => setOptimisticStatus(req.status))
      .catch(() => undefined)
      .finally(() => setRequesting(false));
  };

  const seen = listId != null && isWatched(listId);
  const actions = cardActions(t, {
    listId,
    canRequest: !owned && !optimisticStatus,
    requesting,
    bookmarked: listId != null && inList(listId),
    seen,
    onRequest: request,
    onToggleList: toggleMyList,
    onToggleWatched: toggleWatched,
  });

  return (
    <PosterTile
      label={entry.title}
      asChild
      width={width}
      background={tint}
      watched={seen}
      actions={actions}
      footer={
        <TileCaption
          title={entry.title}
          kind={entry.kind}
          year={entry.year ?? null}
          rating={entry.rating ?? null}
        />
      }
      art={() => (
        <>
          {showImg ? (
            <Img src={poster} alt={entry.title} radius="xl" fill onError={() => setImgOk(false)} />
          ) : (
            <Box fill justify="flex-end" p={12}>
              <Text variant="label" color="white/90" lines={3}>
                {entry.title}
              </Text>
            </Box>
          )}
          <Box absolute start={12} top={12} gap={8}>
            {statusChip(entry, owned, optimisticStatus)}
          </Box>
        </>
      )}
    >
      {detailLink(entry, owned)}
    </PosterTile>
  );
}
