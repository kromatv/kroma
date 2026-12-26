import { type ReactNode, useMemo, useState } from 'react';
import { AspectRatio } from '#ui/components/atoms/aspect-ratio';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Img } from '#ui/components/atoms/img';
import { ScrollArea } from '#ui/components/atoms/scroll-area';
import { styles, useBreakpoint } from '#ui/core';
import { childKey, directChildren } from '#ui/lib/parts/parts';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { GalleryContext, useGallery } from './gallery-context';
import { GalleryViewer } from './gallery-viewer.component';

const SCREEN = 16 / 10;
const WIDTH = { phone: 272, wide: 400 } as const;

interface GalleryRootProps {
  /** Names the pictures, over the one that is shown large. */
  label: string;
  /** Width over height of the frame each picture is fitted in. Defaults to
   *  16 by 10. */
  ratio?: number;
  /** The `Item`s, the best first. */
  children?: ReactNode;
}

function Root({ label, ratio = SCREEN, children }: Readonly<GalleryRootProps>) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const pictures = directChildren(children);
  const large = useMemo(() => ({ ratio }), [ratio]);
  const show = useStableCallback((index: number) => {
    setAt(index);
    setOpen(true);
  });
  return (
    <>
      <PictureRow label={label} ratio={ratio} pictures={pictures} onOpen={show} />
      <GalleryContext value={large}>
        <GalleryViewer
          label={label}
          ratio={ratio}
          pictures={pictures}
          open={open}
          at={at}
          onChange={setAt}
          onClose={() => setOpen(false)}
        />
      </GalleryContext>
    </>
  );
}

interface PictureRowProps {
  label: string;
  ratio: number;
  pictures: readonly ReactNode[];
  onOpen: (index: number) => void;
}

function PictureRow({ label, ratio, pictures, onOpen }: Readonly<PictureRowProps>) {
  const width = useBreakpoint() === 'base' ? WIDTH.phone : WIDTH.wide;
  return (
    <ScrollArea orientation="horizontal" label={label}>
      <Box row gap={12}>
        {pictures.map((picture, index) => (
          <Box key={childKey(picture, index)} w={width}>
            <Opening ratio={ratio} index={index} onOpen={onOpen}>
              {picture}
            </Opening>
          </Box>
        ))}
      </Box>
    </ScrollArea>
  );
}

interface OpeningProps {
  ratio: number;
  index: number;
  onOpen: (index: number) => void;
  children: ReactNode;
}

function Opening({ ratio, index, onOpen, children }: Readonly<OpeningProps>) {
  const place = useMemo(() => ({ ratio, onOpen: () => onOpen(index) }), [ratio, index, onOpen]);
  return <GalleryContext value={place}>{children}</GalleryContext>;
}

interface GalleryItemProps {
  src: string;
  /** What the picture shows. It names the control that opens it. */
  alt: string;
}

/** One picture: whole in its frame, whatever its own shape. */
function Item({ src, alt }: Readonly<GalleryItemProps>) {
  const { ratio, onOpen } = useGallery('Item');
  if (!onOpen) {
    return (
      <Box flex>
        <Img src={src} alt={alt} fit="contain" fill />
      </Box>
    );
  }
  return (
    <Focusable label={alt} onPress={onOpen} style={s.tile}>
      <AspectRatio ratio={ratio}>
        <Img src={src} fit="contain" />
      </AspectRatio>
    </Focusable>
  );
}

const s = styles({
  tile: {
    radius: 'lg',
    overflow: 'hidden',
    bg: 'surface2',
    border: 'border',
    ':hover': { opacity: 0.94 },
    ':press': { opacity: 0.88 },
  },
});

/**
 * Pictures of one thing, in a row that scrolls sideways. Pressing one opens it
 * large, with the others a swipe or an arrow away.
 *
 * ```tsx
 * <Gallery.Root label="Screenshots">
 *   {screenshots.map((src, index) => (
 *     <Gallery.Item key={src} src={src} alt={`Screenshot ${index + 1}`} />
 *   ))}
 * </Gallery.Root>
 * ```
 */
const Gallery = { Root, Item };

export type { GalleryItemProps, GalleryRootProps };
export { Gallery };
