import type { Room } from '@kromatv/client/together';
import type { useRouter } from '@tanstack/react-router';

type Navigator = Pick<ReturnType<typeof useRouter>, 'navigate'>;

const playerOf = (room: Room) =>
  ({ to: '/watch/$id', params: { id: room.itemId }, search: { room: room.id } }) as const;

/** Goes to the invitation's link of `room`, which joins it first when the
 *  viewer was only invited and opens its player. */
export function openRoom(router: Navigator, room: Room): void {
  void router.navigate({ to: '/together/$roomId', params: { roomId: room.id } });
}

/** Goes to the player of `room`, which the viewer already watches in. */
export function watchInRoom(router: Navigator, room: Room): void {
  void router.navigate(playerOf(room));
}

/** Goes from the player of one title to the player of the title `room` moved
 *  on to, in its place, so Back does not return to the title the room left. */
export function followRoom(router: Navigator, room: Room): void {
  void router.navigate({ ...playerOf(room), replace: true });
}
