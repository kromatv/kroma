import { Reaction } from '@kromatv/client/together';
import type { RoomPresence } from '@kromatv/core';
import { useMutation } from '@tanstack/react-query';

/** Sends a reaction to the others in the room of `session`, and says once one
 *  failed: the server refused it, or what was picked is not a reaction. */
export function useRoomReaction(session: RoomPresence) {
  const sent = useMutation({
    mutationFn: (picked: unknown) => session.react(Reaction.parse(picked)),
  });
  return { send: (picked: unknown) => sent.mutate(picked), failed: sent.isError };
}
