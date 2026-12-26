import { partContext } from '#ui/lib/parts/part-context';

/** How a picture of the gallery is drawn: one of the row, that opens it large,
 *  or the large one. */
export interface GalleryPlace {
  ratio: number;
  onOpen?: () => void;
}

export const [GalleryContext, useGallery] = partContext<GalleryPlace>('Gallery.Root');
