import { z } from 'zod';
import type { RequestContext } from '../../core/client';
import type { DeviceId } from '../../core/ids';
import {
  type CastAnnounceBody,
  CastAnnounceReply,
  type CastCommand,
  CastReceiver,
  CastWakeReply,
} from './schemas';

const CommandAccepted = z.object({ seq: z.number() });

/** Cast: start a title on another device (the TV) and keep driving it.
 *
 * Receivers call `announce` on a heartbeat; senders call `receivers` and
 * `command`. Everything needs a session with the `playback` capability -
 * casting is watching, just on another screen. */
export default function castApi(ctx: RequestContext) {
  return {
    /** Registers, keeps alive and acknowledges in one call. The reply carries the commands still to
     * apply, for a television whose socket dropped. */
    announce: (body: CastAnnounceBody) => ctx.post('/cast/announce', CastAnnounceReply, { body }),

    unregister: (receiverId: DeviceId) =>
      ctx.delete('/cast/receivers/:receiverId', { params: { receiverId } }),

    /** The live ones, then the ones that are off and can be brought back, marked `asleep`. */
    receivers: () => ctx.get('/cast/receivers', CastReceiver.array()),

    /** The reply carries steps the caller runs from where it is: the server reaches no television.
     * Success is the receiver turning up in the list, where `play` starts. */
    wake: (receiverId: DeviceId, play?: Extract<CastCommand, { type: 'play' }>) =>
      ctx.post('/cast/receivers/:receiverId/wake', CastWakeReply, {
        params: { receiverId },
        body: { play },
      }),

    forgetWake: (receiverId: DeviceId) =>
      ctx.delete('/cast/receivers/:receiverId/wake', { params: { receiverId } }),

    /** Resolves with its sequence number. Throws `KromaApiError` 404 when the television went away
     * since it was listed. */
    command: async (receiverId: DeviceId, command: CastCommand): Promise<number> => {
      const { seq } = await ctx.post('/cast/receivers/:receiverId/command', CommandAccepted, {
        params: { receiverId },
        body: command,
      });
      return seq;
    },
  };
}

declare module '../../core/client' {
  interface Domains {
    cast: ReturnType<typeof castApi>;
  }
}
