import type { LandscapeTile } from '#app/shared/layout/landscape-tile';
import type { MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import { continueLabel, whoWatches } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { Box } from '@kromatv/ui/kit';
import { RoomFaces } from '#app/features/together/room-faces.component';

const FACE_SIZE = 28;
const FACE_INSET = 10;

/** What every room's tile is drawn with: the copy, the art of a title, and
 *  the press that opens a room. */
export interface RoomTileParts {
  t: Translate;
  artOf: (item: MediaItem) => string | null;
  open: (room: Room) => void;
}

/** The landscape tile of `room`, which plays `item`: the title's art with the
 *  faces of who watches over it, and a line naming them. */
export function roomTile(room: Room, item: MediaItem, parts: RoomTileParts): LandscapeTile {
  return {
    key: room.id,
    title: continueLabel(item).title,
    detail: whoWatches(parts.t, room.members),
    art: parts.artOf(item),
    onPress: () => parts.open(room),
    held: { kind: 'resume', item },
    over: (
      <Box absolute start={FACE_INSET} bottom={FACE_INSET}>
        <RoomFaces people={room.members} size={FACE_SIZE} />
      </Box>
    ),
  };
}
