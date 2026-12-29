import { useT } from '@kromatv/ui';
import {
  Box,
  Focusable,
  FocusRing,
  Img,
  styles,
  tintGradient,
  WatchedBadge,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { HomeTile } from '#tv/features/catalog/home/use-home-tile.hook';

const s = styles({
  tile: { radius: 'xl' },
  art: { radius: 'xl', overflow: 'hidden', w: '100%' },
});

interface ArtTileProps {
  tile: Pick<HomeTile, 'title' | 'tint' | 'onPress' | 'onLongPress'> & Partial<HomeTile>;
  /** What a screen reader says of the tile, where its name alone is not enough. */
  label?: string;
  src: string | null;
  /** The size of the picture. */
  style: StyleProp<ViewStyle>;
  /** What stands under the picture, outside its focus ring. */
  under?: ReactNode;
  /** What is drawn over the picture. */
  children?: ReactNode;
}

/** A title as a picture with words over it: OK opens it, a held OK asks what to do with it. */
export function ArtTile(props: Readonly<ArtTileProps>) {
  const { tile, label = props.tile.title, src, style, under, children } = props;
  const t = useT();

  return (
    <Focusable
      label={tile.watched ? `${label}, ${t('content.watched')}` : label}
      onPress={tile.onPress}
      onLongPress={tile.onLongPress}
      onFocus={tile.onFocus}
      focusScale={1.03}
      style={s.tile}
    >
      <FocusRing asChild>
        <Box style={[s.art, style]}>
          <Img src={src} background={tintGradient(tile.tint)} fill noCrossFade />
          {children}
          {tile.watched ? <WatchedBadge /> : null}
        </Box>
      </FocusRing>
      {under}
    </Focusable>
  );
}
