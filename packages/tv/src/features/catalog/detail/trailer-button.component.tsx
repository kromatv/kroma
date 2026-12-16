import type { TmdbKind } from '@kromatv/client/discovery';
import { TRAILER_LABEL } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';
import { useNav } from '#tv/shared/navigation/router';
import { usePlayableTrailer } from '#tv/features/catalog/detail/use-playable-trailer.hook';

/** The title whose trailer to find, under the kind and id TMDB knows it by. */
export interface TrailerTarget {
  kind: TmdbKind;
  tmdbId: number | null | undefined;
  title: string;
}

/** Opens the title's trailer. Renders nothing until the server says it can play
 * one, and is labelled by how that trailer reaches the viewer. */
export function TrailerButton({
  kind,
  tmdbId,
  title,
  autoFocus,
}: Readonly<TrailerTarget & { autoFocus?: boolean }>) {
  const t = useT();
  const nav = useNav();
  const trailer = usePlayableTrailer(kind, tmdbId);
  if (!trailer || tmdbId == null) {
    return null;
  }
  return (
    <Button
      variant="outline"
      size="lg"
      icon="movie"
      autoFocus={autoFocus}
      label={t(TRAILER_LABEL[trailer.version])}
      onPress={() => nav.go('trailer', { kind, tmdbId, title, trailer })}
    />
  );
}
