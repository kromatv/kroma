import type { UserId } from '@kromatv/client/accounts';
import type { Room, RoomMember } from '@kromatv/client/together';
import type { RoomPresence } from '@kromatv/core';
import { useCallNow, useLiveRoom } from '@kromatv/core/react';
import { FaceTile } from '@kromatv/room-call';
import { usePlayerClearance, useT } from '@kromatv/ui';
import { Box, ease, Focusable, GlideView, styles, useStyles } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { clearOf, FACE_GAP, type PixelBox } from '#app/features/together/room/face-corner';
import { useFacePlace } from '#app/features/together/room/use-face-place.hook';
import { WatcherAvatar } from '#app/features/together/watcher-avatar.component';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const SETTLE_MS = 320;

const sDefinition = styles({
  stage: { z: 25, pointerEvents: 'box-none' },
  row: { position: 'absolute', top: 0, start: 0 },
});

interface RoomTilesProps {
  session: RoomPresence | null;
  viewer: UserId | null;
}

function onCamera(room: Room | null, viewer: UserId | null): RoomMember[] {
  const seen = room?.members.filter(({ call }) => call?.camera) ?? [];
  const others = seen.filter(({ userId }) => userId !== viewer);
  return [...others, ...seen.filter(({ userId }) => userId === viewer)];
}

/** The faces of everyone in a player's room whose camera is on, in small discs
 *  side by side over the picture (PLAY-148), the viewer's own last. The person
 *  drags them to any corner, or presses them to send them to the next one
 *  (PLAY-149), and the device keeps it. They make way for the player's controls
 *  while those show. Nothing without a face, and nothing on a shell that draws
 *  none. */
export function RoomTiles({ session, viewer }: Readonly<RoomTilesProps>) {
  const s = useStyles(sDefinition);
  const { FacePicture } = useAppPlatform();
  const [stage, setStage] = useState<PixelBox | null>(null);
  const members = onCamera(useLiveRoom(session), viewer);
  const measure = ({ nativeEvent }: LayoutChangeEvent) => setStage(nativeEvent.layout);
  if (!FacePicture || members.length === 0) {
    return null;
  }
  return (
    <Box fill dir="ltr" style={s.stage} onLayout={measure}>
      {stage ? <FaceRow members={members} viewer={viewer} stage={stage} /> : null}
    </Box>
  );
}

interface FaceRowProps {
  members: readonly RoomMember[];
  viewer: UserId | null;
  stage: PixelBox;
}

function FaceRow({ members, viewer, stage }: Readonly<FaceRowProps>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const { FacePicture } = useAppPlatform();
  const { faces } = useCallNow().state;
  const clear = clearOf(usePlayerClearance(), stage);
  const { size, at, held, handlers, press } = useFacePlace(members.length, { stage, clear });
  return (
    <GlideView {...at} still={held} ms={SETTLE_MS} easing={ease.glide} style={s.row}>
      <Box {...handlers}>
        <Focusable label={t('together.faces.move')} onPress={press}>
          <Box row gap={FACE_GAP}>
            {members.map((member) => (
              <FaceTile
                key={member.userId}
                person={member}
                picture={faces.get(member.userId)}
                size={size}
                mirrored={member.userId === viewer}
                Face={FacePicture}
              >
                <WatcherAvatar watcher={member} size={size} circle />
              </FaceTile>
            ))}
          </Box>
        </Focusable>
      </Box>
    </GlideView>
  );
}
