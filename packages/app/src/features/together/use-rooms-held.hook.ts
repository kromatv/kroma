import { KromaApiError } from '@kromatv/client';
import { useQuery } from '@tanstack/react-query';
import { useSignedInClient } from '#app/shared/platform/app-platform';

const ABSENT = 404;

/** Whether the server holds rooms: true unless it answers the list of the
 *  viewer's rooms with a 404, as a server from before rooms does. */
export function useRoomsHeld(): boolean {
  const client = useSignedInClient();
  const { error } = useQuery(client.query.together.rooms());
  return !(error instanceof KromaApiError && error.status === ABSENT);
}
