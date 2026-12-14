import type { Importer } from '@kromatv/client/importers';
import { moduleIconUrl, useAdminHost } from '@kromatv/module-sdk';
import { Box, Img } from '@kromatv/ui/kit';

/** The picture of the server an importer reads. An installed importer serves
 * its own, and one the registry offers carries it. */
export function ImporterIcon({
  importer,
  size = 48,
}: Readonly<{ importer: Importer; size?: number }>) {
  const { apiBase } = useAdminHost();
  const src = importer.installed ? moduleIconUrl(importer.id, apiBase) : importer.icon;
  return (
    <Box w={size} h={size} radius="lg" overflow="hidden" bg="tint/6">
      {src ? <Img src={src} fit="cover" fill /> : null}
    </Box>
  );
}
