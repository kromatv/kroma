import { LandscapeRail, useRoomsHeld, useRoomsNow, useRoomTiles } from '@kromatv/app';
import { Box } from '@kromatv/ui/kit';
import { OnlineOnly } from '#mobile/components/online-only.component';
import { SectionTitle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';

function RoomTiles() {
  const t = useT();
  const tiles = useRoomTiles(useRoomsNow());
  return tiles.length > 0 ? (
    <Box>
      <SectionTitle>{t('together.now')}</SectionTitle>
      <LandscapeRail tiles={tiles} />
    </Box>
  ) : null;
}

function HeldRoomTiles() {
  return useRoomsHeld() ? <RoomTiles /> : null;
}

/** Home's *Watching together now* rail: a tile for each room the viewer is in
 *  or invited to, which opens the room. Nothing while the server is out of
 *  reach, for somebody signed out, on a server that holds no rooms, or while
 *  there is no room. */
export function RoomsNowRail() {
  return (
    <OnlineOnly>
      <HeldRoomTiles />
    </OnlineOnly>
  );
}
