import type { ImageBackend, ImageBackendProps } from '@kromatv/ui/kit';
import { useSyncExternalStore } from 'react';
import type { ArtVault } from './art-vault';
import { useServerReachable } from './offline';

type VaultedImageProps = Readonly<{
  backend: ImageBackend;
  vault: ArtVault;
  image: ImageBackendProps;
}>;

function VaultedImage({ backend, vault, image }: VaultedImageProps) {
  useSyncExternalStore(vault.subscribe, vault.snapshot);
  const reachable = useServerReachable();
  const kept = reachable ? null : vault.fileOf(image.uri);
  return backend.render({
    ...image,
    uri: kept ?? image.uri,
    onLoad: (size) => {
      if (reachable) {
        vault.keep(image.uri);
      }
      image.onLoad?.(size);
    },
  });
}

/** `backend`, keeping a copy of each picture it draws in `vault`, and drawing
 *  that copy while the server is out of reach. */
export function vaultedImages(backend: ImageBackend, vault: ArtVault): ImageBackend {
  return {
    ...backend,
    render: (image) => <VaultedImage backend={backend} vault={vault} image={image} />,
  };
}
