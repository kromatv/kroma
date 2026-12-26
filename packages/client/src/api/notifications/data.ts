import { z } from 'zod';
import { RequestId, RequestKind, RequestStatus } from '../requests';

/** `request.submitted` · `request.approved` · `request.denied` ·
 * `request.available`. */
export const RequestEventData = z.object({
  requestId: RequestId,
  kind: RequestKind,
  tmdbId: z.number(),
  status: RequestStatus,
});
export type RequestEventData = z.infer<typeof RequestEventData>;
