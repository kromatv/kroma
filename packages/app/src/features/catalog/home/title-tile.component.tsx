import { entryBackdrop, entryPoster, entryTitle, posterColors } from '@kromatv/core';
import {
  Box,
  Focusable,
  FocusRing,
  type HeldLift,
  Img,
  motion,
  styles,
  tintGradient,
  useHover,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { heldPage, type RowEntry, titleTarget } from './row-entry';

const s = styles({
  hit: { w: '100%' },
  art: {
    overflow: 'hidden',
    transitionProperty: 'transform',
    transitionDuration: `${motion.duration.base}ms`,
  },
  lifted: { transform: [{ translateY: motion.focusLift }] },
});

interface TitleTileProps {
  row: RowEntry;
  /** What a screen reader says of the tile. Defaults to the title's name. */
  label?: string;
  /** The tile's own box. */
  style?: StyleProp<ViewStyle>;
  /** The pressable's box, as wide as the tile where none is given. */
  hitStyle?: StyleProp<ViewStyle>;
  /** What it is lifted on while held: `page` where words stand outside its picture. Defaults to `bare`. */
  lift?: HeldLift;
  children: (hovered: boolean) => ReactNode;
}

/** A title as one stop: a link to its page, with its quick actions under a long press. */
export function TitleTile(props: Readonly<TitleTileProps>) {
  const { row, label, style, hitStyle, lift = 'bare', children } = props;
  const { TitleLink, TitleMenu, openTitle } = useAppPlatform();
  const { hovered, hoverProps } = useHover();
  const target = titleTarget(row.entry);

  return (
    <Box {...hoverProps} style={style}>
      <TitleMenu title={heldPage(row.entry)} lift={lift}>
        {(hold) => (
          <Focusable
            {...hold}
            label={label ?? entryTitle(row.entry)}
            onPress={() => openTitle(target)}
            style={hitStyle ?? s.hit}
            asChild
          >
            <TitleLink {...target}>{children(hovered)}</TitleLink>
          </Focusable>
        )}
      </TitleMenu>
    </Box>
  );
}

interface PictureFrameProps {
  src: string | null;
  /** What the picture's colours come from while it loads. */
  tint: string;
  hovered: boolean;
  /** The part of the picture kept in view where the frame crops it. */
  position?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** A control's picture: it carries the focus ring, lifts under a pointer and holds what is laid over it. */
export function PictureFrame(props: Readonly<PictureFrameProps>) {
  const { src, tint, hovered, position, style, children } = props;

  return (
    <FocusRing lit={hovered} style={[s.art, style, hovered ? s.lifted : null]}>
      <Img
        src={src}
        background={tintGradient(posterColors(tint))}
        position={position}
        opaque
        fill
      />
      {children}
    </FocusRing>
  );
}

const ART = { poster: entryPoster, backdrop: entryBackdrop } as const;

interface TileArtProps extends Omit<PictureFrameProps, 'src' | 'tint'> {
  row: RowEntry;
  art: keyof typeof ART;
  /** How wide the art is drawn, which is how wide it is asked for. */
  width: number;
}

/** A title's art in a {@link PictureFrame}. */
export function TileArt({ row, art, width, ...frame }: Readonly<TileArtProps>) {
  const { client, imageUrl } = useAppPlatform();

  return (
    <PictureFrame
      {...frame}
      src={client && imageUrl(ART[art](client, row.entry, Math.round(width)))}
      tint={titleTarget(row.entry).id}
    />
  );
}
