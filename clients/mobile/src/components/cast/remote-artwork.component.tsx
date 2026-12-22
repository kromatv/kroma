import type { MediaItem } from '@kromatv/client/media';
import { entryTitle, sizedImageUrl } from '@kromatv/core';
import { Box, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Image } from 'expo-image';
import { useWindowDimensions } from 'react-native';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';

export function RemoteArtwork({ item }: Readonly<{ item?: MediaItem }>) {
  const s = useStyles(sDefinition);
  const art = useWideArt(item);

  return (
    <>
      {art ? (
        <Image source={{ uri: art }} style={s.art} contentFit="cover" transition={200} />
      ) : (
        <Box style={[s.art, s.artFallback]}>
          <Icon name="device-tv" size={40} thickness={1.4} color="textDim" />
        </Box>
      )}
      <Text lines={2} style={s.title}>
        {item ? entryTitle({ type: 'movie', item }) : ''}
      </Text>
      {item?.showTitle ? (
        <Text lines={1} style={s.subtitle}>
          {item.showTitle}
        </Text>
      ) : null}
    </>
  );
}

function useWideArt(item: MediaItem | undefined): string | null {
  const { artwork } = useClient().media;
  const { width } = useWindowDimensions();

  if (!item) {
    return null;
  }
  return sizedImageUrl(artwork.backdropFor(item) ?? artwork.posterFor(item), width);
}

const sDefinition = styles({
  art: { w: '100%', aspect: 16 / 9, bg: 'surface1', radius: radius.md },
  artFallback: { center: true },
  title: { ...type.title, color: 'text' },
  subtitle: { ...type.caption, mt: -spacing.sm, color: 'textMuted' },
});
