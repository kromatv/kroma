import type { TmdbKind } from '@kromatv/client/discovery';
import { Button } from '@kromatv/ui/kit';
import { RoundAction } from '#mobile/components/secondary-actions.component';
import { useTrailerLink } from '#mobile/lib/use-trailer-link.hook';

/** Opens the title's trailer, as a wide button or as a round with its name
 *  under it. Draws nothing while the server has none it can play. */
export function TrailerButton({
  kind,
  tmdbId,
  title,
  shape = 'wide',
}: Readonly<{
  kind: TmdbKind;
  tmdbId: number | null | undefined;
  title: string;
  shape?: 'wide' | 'round';
}>) {
  const trailer = useTrailerLink(kind, tmdbId, title);
  if (!trailer) {
    return null;
  }
  if (shape === 'round') {
    return <RoundAction icon="movie" label={trailer.label} onPress={trailer.open} />;
  }
  return <Button variant="outline" icon="movie" label={trailer.label} onPress={trailer.open} />;
}
