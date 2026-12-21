import type { Room } from '@kromatv/client/together';
import type { useRouter } from '@tanstack/react-router';

type Navigator = Pick<ReturnType<typeof useRouter>, 'navigate'>;

/** Goes to the invitation's link of `room`, which joins it first when the
 *  viewer was only invited and opens its player. */
export function openRoom(router: Navigator, room: Room): void {
  void router.navigate({ to: '/together/$roomId', params: { roomId: room.id } });
}

/** Goes to the player of `room`, which the viewer already watches in. */
export function watchInRoom(router: Navigator, room: Room): void {
  void router.navigate({
    to: '/watch/$id',
    params: { id: room.itemId },
    search: { room: room.id },
  });
}
