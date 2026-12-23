import type { CastCommand, CastCommandEnvelope } from '@kromatv/client/cast';

type CarryOut = (command: CastCommand) => Promise<void>;

/** The numbered orders one television has carried out. An order reaches it on
 * the socket and in the reply to an announce, and is carried out once. */
export function createCastOrders() {
  let last = 0;
  return {
    last: () => last,
    /** The server counts from the start again after a dropped socket. */
    startOver: () => {
      last = 0;
    },
    /** Whether the order was a new one, once it is carried out. */
    async take({ seq, command }: CastCommandEnvelope, carryOut: CarryOut): Promise<boolean> {
      if (seq <= last) {
        return false;
      }
      last = seq;
      await carryOut(command);
      return true;
    },
  };
}
export type CastOrders = ReturnType<typeof createCastOrders>;
