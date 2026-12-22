import type { MediaItem } from '@kromatv/client/media';
import { Box, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { useClient } from '#mobile/lib/session';
import { radius, type } from '#mobile/lib/theme';
import { useDownloadAction } from './download-action.hook';
import { DownloadRowArt } from './download-row-art.component';

/** A title whose smaller version the server is still making, on the downloads
 * screen. */
export function WaitingDownloadRow({ item }: Readonly<{ item: MediaItem }>) {
  const s = useStyles(sDefinition);
  const { artwork } = useClient().media;
  const { label, icon, onPress } = useDownloadAction(item);
  return (
    <Pressable onPress={onPress} style={s.row}>
      <DownloadRowArt uri={artwork.backdropFor(item) ?? artwork.posterFor(item)} seed={item.id} />
      <Box style={s.text}>
        <Text lines={2} style={s.title}>
          {item.showTitle ?? item.metadata?.title ?? item.title}
        </Text>
        <Text lines={1} style={s.state}>
          {label}
        </Text>
      </Box>
      <Box style={s.glyph}>
        <Icon name={icon} size={20} color="textMuted" />
      </Box>
    </Pressable>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: 12, p: 8, bg: 'bg', radius: radius.md },
  text: { flex: true, gap: 3 },
  title: { ...type.body, fontWeight: '600' },
  state: { ...type.small },
  glyph: { center: true, w: 36, me: 4 },
});
