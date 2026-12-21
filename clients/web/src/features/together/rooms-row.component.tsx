import { LandscapeRail, useRoomsHeld, useRoomsNow, useRoomTiles } from '@kromatv/app';
import { useT } from '@kromatv/ui';
import { useAuth } from '#web/shared/lib/providers/auth';
import { SectionHeading } from '#web/shared/ui/page/section-heading.component';

function RoomsNow() {
  const t = useT();
  const tiles = useRoomTiles(useRoomsNow());
  if (tiles.length === 0) {
    return null;
  }
  return (
    <section>
      <SectionHeading title={t('together.now')} />
      <LandscapeRail tiles={tiles} />
    </section>
  );
}

function HeldRooms() {
  return useRoomsHeld() ? <RoomsNow /> : null;
}

/** The *Watching together now* row: one card for each room the viewer is in
 *  or invited to, which opens the room. Nothing for somebody signed out, on a
 *  server that holds no rooms, or while there is no room to show. */
export function RoomsRow() {
  const { user } = useAuth();
  return user ? <HeldRooms /> : null;
}
