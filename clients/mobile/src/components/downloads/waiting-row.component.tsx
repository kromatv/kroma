import type { MediaItem } from '@kromatv/client/media';
import { continueLabel } from '@kromatv/core';
import { Box, Icon, ListRow } from '@kromatv/ui/kit';
import { useDownloadAction } from '#mobile/components/download-action.hook';
import { useClient } from '#mobile/lib/session';
import { DownloadFace } from './download-face.component';
import { rowRoom } from './row-room';

/** A title whose smaller version the server is still making. */
export function WaitingRow({ item }: Readonly<{ item: MediaItem }>) {
  const { artwork } = useClient().media;
  const { label, icon, onPress } = useDownloadAction(item);
  const { title, detail } = continueLabel(item);

  return (
    <Box>
      <ListRow.Root
        chevron={false}
        label={[title, detail, label].filter(Boolean).join(', ')}
        style={rowRoom.ended}
        onPress={onPress}
      >
        <DownloadFace
          id={item.id}
          art={artwork.backdropFor(item) ?? artwork.posterFor(item)}
          title={title}
          facts={[detail]}
          note={label}
          noteTone="text"
        />
      </ListRow.Root>
      <Box pointerEvents="none" style={rowRoom.end}>
        <Icon name={icon} size={20} color="textMuted" />
      </Box>
    </Box>
  );
}
