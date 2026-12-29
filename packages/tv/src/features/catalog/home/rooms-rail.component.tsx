import { continueLabel, posterColors, whoWatches } from '@kromatv/core';
import { Feature } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { AvatarGroup, MediaCard, Rail } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { useClient } from '#tv/shared/navigation/router';
import { useConnection } from '#tv/shared/providers/connection';
import { followRooms } from '#tv/shared/together/follow-rooms';
import type { RoomPlaying } from '#tv/shared/together/playing-in';
import { useOpenRoom } from '#tv/shared/together/use-open-room.hook';
import { WatcherFace } from '#tv/shared/together/watcher-face.component';
import { HomeRow } from '#tv/features/catalog/home/home-row.component';
import { ROW_TILE, TILE_ART_W } from '#tv/features/catalog/home/tile-metrics';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

const FACE_SIZE = 40;
const FACES = 3;
const NO_ROOMS: readonly RoomPlaying[] = [];

function useRoomsNow(): readonly RoomPlaying[] {
  const client = useClient();
  const { events } = useConnection();
  const [rooms, setRooms] = useState(NO_ROOMS);
  useEffect(() => followRooms(client, events, setRooms), [client, events]);
  return rooms;
}

interface RoomsRailProps {
  onHold: (title: HeldTitle) => void;
}

function RoomTile({ item, room, onHold }: Readonly<RoomPlaying & RoomsRailProps>) {
  const t = useT();
  const { artwork } = useClient().media;
  const openRoom = useOpenRoom();
  const { members } = room;
  const who = whoWatches(t, members);
  return (
    <MediaCard
      title={continueLabel(item).title}
      overline={who}
      art={artwork.backdropFor(item, TILE_ART_W) ?? artwork.posterFor(item, TILE_ART_W)}
      tint={posterColors(item.id)}
      onPress={() => openRoom(room.id)}
      onLongPress={() => onHold({ kind: 'resume', item, progress: 0 })}
    >
      <AvatarGroup.Root label={who} size={FACE_SIZE} ring="black/46">
        {members.slice(0, FACES).map((member) => (
          <WatcherFace key={member.userId} watcher={member} size={FACE_SIZE} />
        ))}
      </AvatarGroup.Root>
    </MediaCard>
  );
}

function RoomsNow({ onHold }: Readonly<RoomsRailProps>) {
  const t = useT();
  const rooms = useRoomsNow();
  if (rooms.length === 0) {
    return null;
  }
  return (
    <HomeRow title={t('together.now')}>
      <Rail.List {...ROW_TILE}>
        {rooms.map(({ item, room }) => (
          <RoomTile key={room.id} item={item} room={room} onHold={onHold} />
        ))}
      </Rail.List>
    </HomeRow>
  );
}

/** The *Watching together now* row: one card for each room the viewer is in or
 *  invited to, which opens the room. Nothing while there is none, and for an
 *  account without the feature. */
export function RoomsRail({ onHold }: Readonly<RoomsRailProps>) {
  return (
    <Feature flag="watchTogether">
      <RoomsNow onHold={onHold} />
    </Feature>
  );
}
