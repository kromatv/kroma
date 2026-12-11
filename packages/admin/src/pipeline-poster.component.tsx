import type { KromaClient } from '@kromatv/client';
import { ItemId, ShowId } from '@kromatv/client/media';
import type { ElementRow } from '@kromatv/client/pipeline';
import { posterGradient } from '@kromatv/core';
import { useAdminHost } from '@kromatv/module-sdk';
import { Box, Img } from '@kromatv/ui/kit';

interface PosterProps {
  el: ElementRow;
  width: number;
  height: number;
}

function artOf(client: KromaClient, el: ElementRow, width: number): string {
  const generated =
    el.kind === 'series'
      ? client.media.artwork.showPosterUrl(ShowId.parse(el.id))
      : client.media.artwork.posterUrl(ItemId.parse(el.id));
  return client.media.artwork.resolve(el.poster, width) ?? generated;
}

/** An element's poster: its cached art, else the one the server draws for it,
 *  over a gradient seeded by its title. */
export function ElementPoster({ el, width, height }: Readonly<PosterProps>) {
  const { client } = useAdminHost();
  return (
    <Box w={width} h={height} shrink={0} radius="xs" overflow="hidden">
      <Img src={artOf(client, el, width)} background={posterGradient(el.title)} fit="cover" fill />
    </Box>
  );
}
