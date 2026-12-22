import { useCallNow, useLiveRoom } from '@kromatv/core/react';
import { FaceTile } from '@kromatv/room-call';
import { usePlayerClearance } from '@kromatv/ui';
import { ease, GlideView, styles, useStyles } from '@kromatv/ui/kit';
import { usePlaybackBackend } from '#tv/features/playback/player/playback-backend';
import { usePlayerRoom } from '#tv/features/playback/room/player-room';
import { useAuth } from '#tv/shared/providers/auth';
import { WatcherFace } from '#tv/shared/together/watcher-face.component';

const SIZE = 132;
const GAP = 14;
const EDGE = 40;
const SETTLE_MS = 320;

const sDefinition = styles({
  row: {
    position: 'absolute',
    top: 0,
    end: EDGE,
    z: 25,
    row: true,
    gap: GAP,
    pointerEvents: 'none',
  },
});

function useOthersOnCamera() {
  const viewer = useAuth().user?.id;
  const room = useLiveRoom(usePlayerRoom()?.session ?? null);
  return room?.members.filter(({ userId, call }) => call?.camera && userId !== viewer) ?? [];
}

/** The faces of the others in the player's room whose camera is on, in discs
 *  side by side in the top corner of the picture, under the player's bar while
 *  it shows (PLAY-153). The remote passes over them, and the viewer's own is
 *  on the phone it comes from. Nothing without a face, and nothing on a set
 *  that draws none. */
export function RoomFaces() {
  const s = useStyles(sDefinition);
  const seen = useOthersOnCamera();
  const { faces } = useCallNow().state;
  const { top } = usePlayerClearance();
  const Face = usePlaybackBackend().call?.Face;
  if (!Face || seen.length === 0) {
    return null;
  }
  return (
    <GlideView y={Math.max(EDGE, top)} ms={SETTLE_MS} easing={ease.glide} style={s.row}>
      {seen.map((member) => (
        <FaceTile
          key={member.userId}
          person={member}
          size={SIZE}
          picture={faces.get(member.userId)}
          Face={Face}
        >
          <WatcherFace watcher={member} size={SIZE} />
        </FaceTile>
      ))}
    </GlideView>
  );
}
