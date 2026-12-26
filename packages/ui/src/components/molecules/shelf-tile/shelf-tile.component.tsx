import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { nameOf } from '#ui/lib/a11y/name-of';
import { sortParts } from '#ui/lib/parts/parts';

interface ShelfTileRootProps extends Omit<FocusableProps, 'children' | 'style' | 'label'> {
  /** The parts. `Media` goes first and `Trailing` last, a stop of its own
   *  beside the tile; everything else is the column between them, in the order
   *  it is written. Its first plain text names the tile to assistive tech. */
  children?: ReactNode;
}

function Root({ children, ...control }: Readonly<ShelfTileRootProps>) {
  const [media, trailing, words] = sortParts(children, Media, Trailing);
  return (
    <Box row gap={12} align="center">
      <Focusable {...control} label={nameOf(words)} style={s.face}>
        {media}
        <Box flex minW={0} gap={2}>
          {words}
        </Box>
      </Focusable>
      {trailing}
    </Box>
  );
}

const MEDIA = 60;

/** The mark of the thing. */
function Media({ src }: Readonly<{ src: string | null | undefined }>) {
  return (
    <Box
      w={MEDIA}
      h={MEDIA}
      shrink={0}
      radius="lg"
      overflow="hidden"
      bg={src ? undefined : 'tint/5'}
    >
      {src ? <Img src={src} fit="cover" fill /> : null}
    </Box>
  );
}

/** What the thing is called. */
function Label(props: Readonly<{ children: ReactNode }>) {
  return <Text variant="label" lines={2} {...props} />;
}

/** What it is for, in one line or two. */
function Hint(props: Readonly<{ children: ReactNode }>) {
  return <Text variant="meta" color="textMuted" lines={2} {...props} />;
}

/** What can be done with it without opening it. */
function Trailing({ children }: Readonly<{ children: ReactNode }>) {
  return <Box shrink={0}>{children}</Box>;
}

const s = styles({
  face: {
    row: true,
    flex: true,
    minW: 0,
    align: 'center',
    gap: 14,
    p: 8,
    m: -8,
    radius: 'xl',
    ':hover': { bg: 'tint/4' },
    ':press': { bg: 'tint/8' },
  },
});

/**
 * One thing on a shelf of a storefront: its mark, its name and what it is for,
 * with no card around it. Made for a `<Grid>`.
 *
 * ```tsx
 * <ShelfTile.Root onPress={open}>
 *   <ShelfTile.Media src={app.icon} />
 *   <ShelfTile.Label>{app.name}</ShelfTile.Label>
 *   <ShelfTile.Hint>{app.tagline}</ShelfTile.Hint>
 *   <ShelfTile.Trailing>
 *     <Button size="sm" label="Install" onPress={install} />
 *   </ShelfTile.Trailing>
 * </ShelfTile.Root>
 * ```
 */
const ShelfTile = { Root, Media, Label, Hint, Trailing };

export type { ShelfTileRootProps };
export { ShelfTile };
