import type { TmdbKind } from '@kromatv/client/discovery';
import { playableTrailer } from '@kromatv/core';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { BlackScreen } from '#web/features/playback/black-screen.component';
import { TrailerPlayer } from '#web/features/playback/clip/trailer-player.component';
import { useBack } from '#web/shared/lib/navigation/use-back.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

interface TrailerPageProps {
  kind: TmdbKind;
  tmdbId: number;
  title?: string;
}

/** The best trailer of a title, under `title` or its own name. A title with
 * none this server can play closes the page at once. */
export function TrailerPage({ kind, tmdbId, title }: Readonly<TrailerPageProps>) {
  const { client } = useWebRuntime();
  const close = useBack('/');
  const { data } = useSuspenseQuery(client.query.trailers.list(kind, tmdbId));
  const trailer = playableTrailer(data);
  useEffect(() => {
    if (!trailer) {
      close();
    }
  });
  if (!trailer) {
    return <BlackScreen />;
  }
  return (
    <TrailerPlayer
      key={trailer.video}
      kind={kind}
      tmdbId={tmdbId}
      trailer={trailer}
      title={title ?? trailer.name}
      onClose={close}
    />
  );
}
