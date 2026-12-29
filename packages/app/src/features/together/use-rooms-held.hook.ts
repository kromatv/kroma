import { KromaApiError } from '@kromatv/client';
import { useFlag } from '@kromatv/core/react';
import { useQuery } from '@tanstack/react-query';
import { useSignedInClient } from '#app/shared/platform/app-platform';

const ABSENT = 404;

/** Whether the viewer may watch together: their account has the feature, and
 *  the server does not answer the list of their rooms with a 404, as one from
 *  before rooms does. */
export function useRoomsHeld(): boolean {
  const client = useSignedInClient();
  const isOn = useFlag('watchTogether');
  const { error } = useQuery({ ...client.query.together.rooms(), enabled: isOn });
  return isOn && !(error instanceof KromaApiError && error.status === ABSENT);
}
