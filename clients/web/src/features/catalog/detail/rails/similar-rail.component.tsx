import { tmdbKindOf } from '@kromatv/client/discovery';
import { posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { classes, type HostElement, useStyles } from '@kromatv/ui/kit';
import { RailSection } from '#web/features/catalog/detail/rails/rail-section.component';
import type { SimilarTarget } from '#web/shared/lib/catalog/title-view';
import { Poster, PosterRail, page } from '#web/shared/ui';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

function linkTo({ kind, localId, tmdbId }: SimilarTarget): HostElement | undefined {
  if (localId) {
    return (
      <RouteLink to={kind === 'show' ? '/shows/$id' : '/movies/$id'} params={{ id: localId }} />
    );
  }
  if (tmdbId == null) {
    return undefined;
  }
  return (
    <RouteLink
      to="/discover/$type/$tmdbId"
      params={{ type: tmdbKindOf(kind), tmdbId: String(tmdbId) }}
    />
  );
}

function SimilarPoster({ target }: Readonly<{ target: SimilarTarget }>) {
  const link = linkTo(target);
  return (
    <Poster
      title={target.title}
      genre={target.genre}
      colors={posterColors(target.key)}
      poster={target.poster}
      asChild={link !== undefined}
    >
      {link}
    </Poster>
  );
}

/** Titles like the one on screen, each leading to its page in the library, or
 * to its TMDB one while it is not on disk. */
export function SimilarRail({ targets }: Readonly<{ targets: readonly SimilarTarget[] }>) {
  const pageScoped = useStyles(page);
  const t = useT();
  if (targets.length === 0) {
    return null;
  }
  return (
    <RailSection title={t('content.similarTitles')} titleGap={16}>
      <div className={classes(pageScoped.gutter)}>
        <PosterRail data={targets} renderItem={(target) => <SimilarPoster target={target} />} />
      </div>
    </RailSection>
  );
}
