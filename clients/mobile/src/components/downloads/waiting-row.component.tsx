import type { MediaItem } from '@kromatv/client/media';
import { Box, Icon, styles, useStyles } from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { useDownloadAction } from '#mobile/components/download-action.hook';
import { useClient } from '#mobile/lib/session';
import { radius } from '#mobile/lib/theme';
import { DownloadFace } from './download-face.component';

/** A title whose smaller version the server is still making. */
export function WaitingRow({ item }: Readonly<{ item: MediaItem }>) {
  const s = useStyles(sDefinition);
  const { artwork } = useClient().media;
  const { label, icon, onPress } = useDownloadAction(item);

  return (
    <Pressable onPress={onPress} style={s.row}>
      <DownloadFace
        item={item}
        art={artwork.backdropFor(item) ?? artwork.posterFor(item)}
        detail={label}
      />
      <Box style={s.glyph}>
        <Icon name={icon} size={20} color="textMuted" />
      </Box>
    </Pressable>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: 12, p: 8, bg: 'bg', radius: radius.md },
  glyph: { center: true, w: 36, me: 4 },
});
